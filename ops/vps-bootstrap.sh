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
#   - writing the .env. You copy the template and fill it in yourself. A
#     bootstrap script that generates secrets tends to leave them in shell
#     history and in this file's own logs.
#   - opening any inbound port beyond SSH. Cloudflare runs on this host and
#     dials *out*; the stack publishes only 127.0.0.1:3000 for it to connect to,
#     so nothing needs to be reachable from the internet.

set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }

TARGET_USER=${SUDO_USER:-root}
DATA_ROOT=/srv/undangon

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

# ── Firewall ────────────────────────────────────────────────────────────────
step "Firewall"
if command -v ufw >/dev/null; then
  ufw --force default deny incoming
  ufw --force default allow outgoing
  ufw allow OpenSSH
  ufw --force enable
  echo "    deny-all inbound except SSH"
  echo "    NOTE: docker publishes ports by writing iptables rules directly, which"
  echo "          bypasses ufw entirely. So ufw is NOT what protects the stack."
  echo "          docker-compose.prod.yml publishes exactly one port and binds it"
  echo "          to 127.0.0.1, for the host Cloudflare/proxy to dial. Binding to"
  echo "          loopback is the real control; 0.0.0.0 would be internet-facing"
  echo "          no matter what ufw says."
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

  1. Create the .env beside the compose files and fill it in:

       cd /opt/undangon
       cp .env.example .env && chmod 600 .env

     Every key there is prefixed with the service that consumes it, so it is
     obvious what belongs where. The ones with no safe default:

       DEPLOY_IMAGE_TAG          the tag to deploy (never \`latest\`)
       DEPLOY_GHCR_USER          github username
       DEPLOY_GHCR_TOKEN         PAT with read:packages
       API_PAYLOAD_SECRET        openssl rand -base64 32
       API_SERVER_URL            https://your-domain.com/api
       API_ALLOWED_ORIGINS       https://your-domain.com
       API_SEED_ADMIN_PASSWORD   openssl rand -base64 24
       API_SEED_SYSADMIN_PASSWORD
       WEB_SITE_URL              https://your-domain.com
       DB_PASSWORD               openssl rand -base64 24
       BACKUP_RESTIC_REPOSITORY  s3:<endpoint>/<bucket>
       BACKUP_RESTIC_PASSWORD    openssl rand -base64 32
       BACKUP_AWS_ACCESS_KEY_ID  bucket-scoped key, never account-wide
       BACKUP_AWS_SECRET_ACCESS_KEY
       BACKUP_HEALTHCHECK_URL    dead-man's-switch ping

     Without API_SEED_ADMIN_PASSWORD the seed refuses to create a
     known-password superuser, so a fresh database gets NO admin login at all.

     ${BOLD}Losing BACKUP_RESTIC_PASSWORD makes every backup permanently
     unreadable.${RESET} Save it in a password manager and offline before the
     first run. Note .env is gitignored, so \`git clean -xdf\` deletes it —
     keep a copy off the box.

  2. Check your work, without starting anything:

       node ops/preflight.mjs

  3. Point your host-side Cloudflare tunnel (or reverse proxy) at
     http://127.0.0.1:3000. That is the only port the stack publishes, and it
     is bound to loopback. Route the web app only — never expose the API or
     the database directly, or the session cookie stops being first-party.
     It must terminate TLS: the public security page and the DPA both state
     that traffic is encrypted in transit, and \`Secure\` cookies require it.

  4. ./ops/deploy.sh

  Full walkthrough: docs/ops/deployment.md
EOF
