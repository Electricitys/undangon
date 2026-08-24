#!/usr/bin/env bash
#
# One-time VPS preparation. Run once on a fresh box, before the first deploy:
#
#   sudo ./ops/vps-bootstrap.sh
#
# Idempotent — safe to re-run. It provisions the host; it does not deploy
# anything and never touches application data.
#
# Deliberately NOT done here:
#   - writing /etc/undangon/*.env. The template is printed at the end and you
#     fill it in yourself. A bootstrap script that generates secrets tends to
#     leave them in shell history and in this file's own logs.
#   - opening any inbound port beyond SSH. Cloudflare Tunnel dials *out*, so
#     nothing needs to be reachable from the internet.

set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }

TARGET_USER=${SUDO_USER:-root}
DATA_ROOT=/srv/undangon
SECRETS_DIR=/etc/undangon

BOLD=$(tput bold 2>/dev/null || true); RESET=$(tput sgr0 2>/dev/null || true)
step() { echo; echo "${BOLD}==> $*${RESET}"; }

# ── Docker ──────────────────────────────────────────────────────────────────
step "Docker"
if command -v docker >/dev/null && docker compose version >/dev/null 2>&1; then
  echo "    already installed: $(docker --version)"
else
  echo "    installing via get.docker.com (includes the compose plugin)"
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

if [ "${TARGET_USER}" != "root" ]; then
  usermod -aG docker "${TARGET_USER}"
  echo "    added ${TARGET_USER} to the docker group (log out and back in for it to take effect)"
fi

# ── Data directories ────────────────────────────────────────────────────────
step "Data directories under ${DATA_ROOT}"
# Outside the git checkout on purpose. These used to live at ./postgres and
# ./apps/api/media, where `git clean -xdf` or a fresh clone would delete the
# production database and every uploaded image.
mkdir -p "${DATA_ROOT}/postgres" "${DATA_ROOT}/media"

# The postgres image runs as uid 999 and refuses to start on a group- or
# world-readable PGDATA.
chown -R 999:999 "${DATA_ROOT}/postgres"
chmod 700 "${DATA_ROOT}/postgres"

# The api image runs as uid 1001 (`nextjs`) and must be able to write uploads.
chown -R 1001:1001 "${DATA_ROOT}/media"
chmod 755 "${DATA_ROOT}/media"
echo "    ${DATA_ROOT}/postgres  (999:999, 700)"
echo "    ${DATA_ROOT}/media     (1001:1001, 755)"

# ── Secrets ─────────────────────────────────────────────────────────────────
step "Secrets directory ${SECRETS_DIR}"
mkdir -p "${SECRETS_DIR}"
chmod 700 "${SECRETS_DIR}"
for f in app.env backup.env; do
  if [ ! -f "${SECRETS_DIR}/${f}" ]; then
    touch "${SECRETS_DIR}/${f}"
    echo "    created empty ${SECRETS_DIR}/${f}"
  fi
  chmod 600 "${SECRETS_DIR}/${f}"
done

# ── Firewall ────────────────────────────────────────────────────────────────
step "Firewall"
if command -v ufw >/dev/null; then
  ufw --force default deny incoming
  ufw --force default allow outgoing
  ufw allow OpenSSH
  ufw --force enable
  echo "    deny-all inbound except SSH"
  echo "    NOTE: docker publishes ports by writing iptables rules directly, which"
  echo "          bypasses ufw. docker-compose.prod.yml publishes none, which is"
  echo "          what actually keeps the API and database unreachable."
else
  echo "    ufw not installed; skipping. Configure your provider's firewall to"
  echo "    allow only SSH inbound."
fi

# ── Unattended security upgrades ────────────────────────────────────────────
step "Unattended security upgrades"
if command -v apt-get >/dev/null; then
  DEBIAN_FRONTEND=noninteractive apt-get install -y unattended-upgrades >/dev/null
  dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null 2>&1 || true
  echo "    enabled"
else
  echo "    not a Debian/Ubuntu host; configure automatic security updates yourself."
fi

# ── Next steps ──────────────────────────────────────────────────────────────
cat <<EOF

${BOLD}Host ready. Remaining steps:${RESET}

  1. Fill in ${SECRETS_DIR}/app.env:

       PAYLOAD_SECRET=\$(openssl rand -base64 32)
       POSTGRES_PASSWORD=\$(openssl rand -base64 24)
       POSTGRES_DB=undangon-db
       POSTGRES_USER=postgres
       SERVER_URL=https://your-domain.com/api
       ALLOWED_ORIGINS=https://your-domain.com
       SERVER_API_KEY=<from the keys collection>
       SEED_ADMIN_PASSWORD=\$(openssl rand -base64 24)
       SEED_SYSADMIN_PASSWORD=\$(openssl rand -base64 24)
       GHCR_USER=<github username>
       GHCR_TOKEN=<PAT with read:packages>
       TUNNEL_TOKEN=<from the Cloudflare Zero Trust dashboard>

  2. Fill in ${SECRETS_DIR}/backup.env:

       RESTIC_REPOSITORY=s3:<endpoint>/<bucket>
       RESTIC_PASSWORD=\$(openssl rand -base64 32)   # STORE THIS OFFLINE TOO
       AWS_ACCESS_KEY_ID=<bucket-scoped key>
       AWS_SECRET_ACCESS_KEY=<secret>
       HEALTHCHECK_URL=<dead-man's-switch ping URL>

     ${BOLD}Losing RESTIC_PASSWORD makes every backup permanently unreadable.${RESET}
     Save it in a password manager and somewhere offline before the first run.

  3. Create the .env beside the compose files with IMAGE_TAG and IMAGE_SOURCE.
  4. Point the Cloudflare tunnel's public hostname at http://web:3000.
  5. ./ops/deploy.sh

  Full walkthrough: docs/ops/deployment.md
EOF
