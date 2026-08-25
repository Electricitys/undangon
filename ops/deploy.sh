#!/usr/bin/env bash
#
# Deploy Undangon to the VPS.
#
#   ./ops/deploy.sh              # normal deploy
#   ./ops/deploy.sh --no-backup  # skip the pre-deploy backup (see the warning below)
#   ./ops/deploy.sh --dry-run    # print what would happen, change nothing
#
# Order is the safety property here:
#
#   preflight → images → BACKUP → db up → migrate → release → verify
#
# The backup happens *before* migrations because migrations are the one step
# that cannot be rolled back by re-running this script. Rolling the code back is
# changing IMAGE_TAG; rolling a schema back means restoring that backup. Skipping
# the backup removes the only recovery path from a bad migration.
#
# Migrations run to completion and must exit 0 before any new container starts.
# Serving new code against a half-migrated schema is worse than being down.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_ROOT}"

COMPOSE_FILES=(-f docker-compose.yml -f docker-compose.prod.yml)
ENV_FILE=${ENV_FILE:-.env}
DRY_RUN=false
RUN_BACKUP=true

for a in "$@"; do
  case "$a" in
    --dry-run) DRY_RUN=true ;;
    --no-backup) RUN_BACKUP=false ;;
    -h | --help) sed -n '2,20p' "$0" | sed 's/^# \?//'; exit 0 ;;
    *) echo "Unknown argument: $a" >&2; exit 2 ;;
  esac
done

BOLD=$(tput bold 2>/dev/null || true)
RED=$(tput setaf 1 2>/dev/null || true)
YELLOW=$(tput setaf 3 2>/dev/null || true)
GREEN=$(tput setaf 2 2>/dev/null || true)
RESET=$(tput sgr0 2>/dev/null || true)

step() { echo; echo "${BOLD}==> $*${RESET}"; }
info() { echo "    $*"; }
warn() { echo "${YELLOW}    WARNING: $*${RESET}"; }
die() { echo "${RED}${BOLD}FAILED: $*${RESET}" >&2; exit 1; }

run() {
  if [ "${DRY_RUN}" = true ]; then echo "    [dry-run] $*"; else "$@"; fi
}

compose() { docker compose "${COMPOSE_FILES[@]}" "$@"; }

# `compose ps --status running --services` cannot be used for this: it lists
# configured services regardless of the filter, so it reports `db` as running on
# a box where nothing has ever started. On a first deploy that sent the script
# into a backup of a database that does not exist, which failed, which aborted
# the deploy. Inspect the container's actual state instead.
db_is_running() {
  local cid
  cid=$(compose ps -q db 2>/dev/null) || return 1
  [ -n "${cid}" ] || return 1
  [ "$(docker inspect -f '{{.State.Running}}' "${cid}" 2>/dev/null)" = "true" ]
}

# ─────────────────────────────────────────────────────────────────────────────
# 1. Preflight
# ─────────────────────────────────────────────────────────────────────────────
step "1/8  Preflight"

command -v docker >/dev/null || die "docker is not installed. Run ops/vps-bootstrap.sh first."
docker compose version >/dev/null 2>&1 || die "the docker compose plugin is not installed."
docker info >/dev/null 2>&1 || die "cannot talk to the docker daemon (is it running? are you in the docker group?)"
command -v node >/dev/null || die "node is required to run the environment preflight."

# One env file, beside the compose files. Compose reads it on its own for
# `${...}` interpolation; sourcing it here as well is what lets this script make
# decisions from the same values (which images to pull, whether to build).
#
# Missing is fatal rather than a warning: every service now takes its
# configuration from here, so continuing would either fail on a `:?` guard
# halfway through or — worse — stand something up on a development default.
if [ ! -f "${ENV_FILE}" ]; then
  die "${ENV_FILE} not found. Copy the template and fill it in:
       cp .env.example ${ENV_FILE} && chmod 600 ${ENV_FILE}"
fi

info "sourcing ${ENV_FILE}"
set -a
# The `./` is required for a bare filename: POSIX `.` searches PATH when the
# operand contains no slash, so `. .env` would look in /usr/bin and elsewhere
# before the working directory. An operand that already has a slash — an
# absolute ENV_FILE override — must be left alone.
case "${ENV_FILE}" in
  */*) # shellcheck disable=SC1090
       . "${ENV_FILE}" ;;
  *)   # shellcheck disable=SC1090
       . "./${ENV_FILE}" ;;
esac
set +a

perms=$(stat -c '%a' "${ENV_FILE}")
case "${perms}" in
  600 | 400) ;;
  *) warn "${ENV_FILE} is mode ${perms}; it holds secrets and should be 600." ;;
esac

export NODE_ENV=${NODE_ENV:-production}
# The .env keys carry service prefixes so it is obvious who consumes what; this
# script's own knobs are the DEPLOY_* set.
IMAGE_SOURCE=${DEPLOY_IMAGE_SOURCE:-registry}
IMAGE_TAG=${DEPLOY_IMAGE_TAG:-}
REGISTRY=${DEPLOY_REGISTRY:-ghcr.io/ilomon10}
GHCR_USER=${DEPLOY_GHCR_USER:-}
GHCR_TOKEN=${DEPLOY_GHCR_TOKEN:-}
export IMAGE_SOURCE IMAGE_TAG REGISTRY

node ops/preflight.mjs --node-env "${NODE_ENV}" \
  || die "environment preflight failed. Nothing was started; fix the variables above and re-run."

# ─────────────────────────────────────────────────────────────────────────────
# 2. Images
# ─────────────────────────────────────────────────────────────────────────────
step "2/8  Images (source: ${IMAGE_SOURCE})"

if [ "${IMAGE_SOURCE}" = "registry" ]; then
  if [ -n "${GHCR_TOKEN:-}" ]; then
    # REGISTRY carries host+namespace (ghcr.io/owner); `docker login` wants the
    # host alone. Strip at the first slash, after defaulting — `${REGISTRY%%/*}`
    # on an unset REGISTRY yields an empty string and logs in to Docker Hub.
    registry_host="${REGISTRY:-ghcr.io}"; registry_host="${registry_host%%/*}"
    info "logging in to ${registry_host} as ${GHCR_USER}"
    # --password-stdin so the token never appears in `ps` or the shell history.
    [ "${DRY_RUN}" = true ] || printf '%s' "${GHCR_TOKEN}" \
      | docker login "${registry_host}" --username "${GHCR_USER}" --password-stdin >/dev/null \
      || die "docker login failed. Check GHCR_USER / GHCR_TOKEN (the PAT needs read:packages)."
  fi
  info "pulling tag ${IMAGE_TAG}"
  run compose pull --quiet web api font-source || die "could not pull images for tag ${IMAGE_TAG}."
  run docker pull "${REGISTRY:-ghcr.io/ilomon10}/undangon-migrator:${IMAGE_TAG}" \
    || die "could not pull the migrator image for tag ${IMAGE_TAG}."

elif [ "${IMAGE_SOURCE}" = "build" ]; then
  # ── RAM gate ───────────────────────────────────────────────────────────────
  # apps/api builds with --max-old-space-size=8000, i.e. it asks for an 8 GB
  # Node heap. Building under that does not fail cleanly — it OOM-kills part way
  # through, often after twenty minutes, sometimes taking the running stack's
  # memory with it. Better to refuse.
  mem_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
  swap_kb=$(awk '/^SwapTotal:/ {print $2}' /proc/meminfo)
  total_gb=$(( (mem_kb + swap_kb) / 1024 / 1024 ))
  info "detected ${total_gb} GB of RAM + swap"

  if [ "${total_gb}" -lt 4 ]; then
    echo
    echo "${RED}${BOLD}    Refusing to build: ${total_gb} GB RAM + swap is not enough.${RESET}"
    echo "    The api build requests an 8 GB Node heap and will be OOM-killed."
    echo
    echo "    Build in CI and pull instead:"
    echo "      1. push a git tag; .github/workflows/release.yml builds and pushes to ghcr.io"
    echo "      2. set IMAGE_SOURCE=registry and IMAGE_TAG=<tag> in .env"
    echo "      3. re-run this script"
    exit 1
  fi

  if [ "${total_gb}" -lt 8 ]; then
    echo
    warn "${total_gb} GB RAM + swap is below the 8 GB this build wants."
    echo "    It may be OOM-killed part way through. To add swap:"
    echo "      sudo fallocate -l 8G /swapfile && sudo chmod 600 /swapfile"
    echo "      sudo mkswap /swapfile && sudo swapon /swapfile"
    echo
    if [ "${DRY_RUN}" = false ]; then
      printf "    Type 'yes' to build anyway: "
      read -r reply
      [ "${reply}" = "yes" ] || die "aborted at the RAM gate."
    fi
  fi

  # Stop the stack first so the build is not competing with Postgres and the
  # app for the memory it just barely has.
  info "stopping the stack for the build"
  run compose down
  info "building (this takes a while)"
  run compose build web api font-source
  run docker build -f apps/api/Dockerfile --target migrator \
    -t "${REGISTRY:-ghcr.io/ilomon10}/undangon-migrator:${IMAGE_TAG}" . \
    || die "migrator image build failed."
else
  die "IMAGE_SOURCE must be 'registry' or 'build', not '${IMAGE_SOURCE}'."
fi

# ─────────────────────────────────────────────────────────────────────────────
# 3. Backup — before anything mutates
# ─────────────────────────────────────────────────────────────────────────────
step "3/8  Pre-deploy backup"

if [ "${RUN_BACKUP}" = false ]; then
  warn "--no-backup: no restore point for this deploy. A bad migration will not be recoverable."
elif ! db_is_running; then
  info "database is not running yet (first deploy?) — nothing to back up."
else
  run compose build backup
  run compose run --rm backup /usr/local/bin/backup.sh \
    || die "pre-deploy backup failed. Refusing to migrate without a restore point (override with --no-backup)."
fi

# ─────────────────────────────────────────────────────────────────────────────
# 4. Database
# ─────────────────────────────────────────────────────────────────────────────
step "4/8  Database"

run compose up -d db

if [ "${DRY_RUN}" = false ]; then
  info "waiting for the database to report healthy"
  for _ in $(seq 1 60); do
    state=$(docker inspect --format '{{.State.Health.Status}}' \
      "$(compose ps -q db)" 2>/dev/null || echo starting)
    [ "${state}" = "healthy" ] && break
    sleep 2
  done
  [ "${state:-}" = "healthy" ] || die "database did not become healthy. See: docker compose logs db"
  info "database healthy"
fi

# ─────────────────────────────────────────────────────────────────────────────
# 5. Migrations
# ─────────────────────────────────────────────────────────────────────────────
step "5/8  Migrations"

# The migrator image carries --force-accept-warning. Without it Payload blocks
# on an interactive "you've run Payload in dev mode… proceed?" prompt and the
# deploy hangs forever rather than failing. See docs/ops/migrations.md.
run compose --profile tools run --rm migrator \
  || die "migrations failed. The previous version is still serving; nothing new was released.
       Investigate before retrying — see docs/ops/migrations.md."

# ─────────────────────────────────────────────────────────────────────────────
# 6. Release
# ─────────────────────────────────────────────────────────────────────────────
step "6/8  Release"

run compose up -d --remove-orphans

# ─────────────────────────────────────────────────────────────────────────────
# 7. Verify
# ─────────────────────────────────────────────────────────────────────────────
step "7/8  Verify"

if [ "${DRY_RUN}" = false ]; then
  for service in api font-source web; do
    info "waiting for ${service}"
    healthy=false
    for _ in $(seq 1 60); do
      state=$(docker inspect --format '{{.State.Health.Status}}' \
        "$(compose ps -q "${service}")" 2>/dev/null || echo starting)
      if [ "${state}" = "healthy" ]; then healthy=true; break; fi
      sleep 3
    done
    if [ "${healthy}" = false ]; then
      echo
      compose logs --tail 40 "${service}" || true
      die "${service} did not become healthy. Logs above.
       Roll back with: DEPLOY_IMAGE_TAG=<previous> ./ops/deploy.sh"
    fi
    info "${service} healthy"
  done
fi

# ─────────────────────────────────────────────────────────────────────────────
# 8. Cleanup
# ─────────────────────────────────────────────────────────────────────────────
step "8/8  Cleanup"
run docker image prune -f >/dev/null
info "dangling images pruned"

echo
echo "${GREEN}${BOLD}Deployed ${IMAGE_TAG:-<built locally>}.${RESET}"
echo "  Logs:     docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f"
echo "  Rollback: DEPLOY_IMAGE_TAG=<previous-tag> ./ops/deploy.sh"
echo "            (code only — a schema change needs a restore; see docs/ops/backups.md)"
