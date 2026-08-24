#!/bin/sh
#
# The restore drill. This — not "the backup job ran" — is the thing that proves
# the backups are a control rather than a hope.
#
#   docs/compliance/iso-27001-27701-roadmap.md: "An untested backup is not a
#   control."
#
# Restores the newest database snapshot into a throwaway Postgres instance,
# asserts the core tables actually contain rows, spot-checks that files
# referenced by `media` rows are present in the media snapshot, then tears
# everything down and prints how long it took. **That elapsed time is the RTO**
# — write it into docs/ops/backups.md rather than guessing.
#
# Run it from the compose stack, where `db` is already on the network:
#
#   docker compose -f docker-compose.yml -f docker-compose.prod.yml \
#     run --rm backup /usr/local/bin/restore-test.sh
#
# It never touches the production database. The scratch server is a second
# postgres process started inside *this* container on a private port and a
# temporary data directory, so there is no path by which a mistake here can
# write to `db`.

set -eu
# shellcheck disable=SC3040
set -o pipefail 2>/dev/null || { echo "FATAL: shell has no pipefail" >&2; exit 1; }

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY is required}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required}"

SCRATCH_DIR=${SCRATCH_DIR:-/tmp/restore-test}
SCRATCH_PGDATA="${SCRATCH_DIR}/pgdata"
SCRATCH_PORT=${SCRATCH_PORT:-55432}
SCRATCH_DB=restore_test
DUMP_PATH="${SCRATCH_DIR}/undangon-db.dump"
MEDIA_RESTORE="${SCRATCH_DIR}/media"

started=$(date +%s)
log() { echo "[restore-test] $(date -u '+%H:%M:%S') $*"; }
fail() { echo "[restore-test] FAILED: $*" >&2; exit 1; }

cleanup() {
  if [ -f "${SCRATCH_PGDATA}/postmaster.pid" ]; then
    pg_ctl -D "${SCRATCH_PGDATA}" -m immediate stop >/dev/null 2>&1 || true
  fi
  rm -rf "${SCRATCH_DIR}"
}
trap cleanup EXIT

rm -rf "${SCRATCH_DIR}"
mkdir -p "${SCRATCH_DIR}" "${MEDIA_RESTORE}"

# The scratch cluster must not run as root; postgres refuses.
chown -R postgres:postgres "${SCRATCH_DIR}"
as_pg() { su postgres -s /bin/sh -c "$*"; }

# ── 1. Pull the newest database snapshot out of the repository ──────────────
log "fetching latest db snapshot"
# Path must match where backup.sh wrote the dump — restic stores the absolute
# path it was given, so this is `${DUMP_DIR}/undangon-db.dump`, not a bare name.
SNAPSHOT_PATH="${DUMP_DIR:-/tmp}/undangon-db.dump"
restic dump --tag db latest "${SNAPSHOT_PATH}" > "${DUMP_PATH}" \
  || fail "could not dump ${SNAPSHOT_PATH} out of the latest db snapshot"

dump_size=$(wc -c < "${DUMP_PATH}")
[ "${dump_size}" -gt 1024 ] || fail "restored dump is only ${dump_size} bytes — almost certainly truncated"
log "dump retrieved (${dump_size} bytes)"
chown postgres:postgres "${DUMP_PATH}"

# ── 2. Stand up a scratch server and load it ────────────────────────────────
log "starting scratch postgres on port ${SCRATCH_PORT}"
as_pg "initdb -D '${SCRATCH_PGDATA}' --auth=trust --username=postgres" >/dev/null
as_pg "pg_ctl -D '${SCRATCH_PGDATA}' -o '-p ${SCRATCH_PORT} -c listen_addresses=127.0.0.1' -w start" >/dev/null
as_pg "createdb -h 127.0.0.1 -p ${SCRATCH_PORT} -U postgres ${SCRATCH_DB}"

log "restoring dump"
# --exit-on-error is the point: a restore that half-works must fail the drill,
# not print warnings and report success.
as_pg "pg_restore --exit-on-error --no-owner --no-acl \
  -h 127.0.0.1 -p ${SCRATCH_PORT} -U postgres -d ${SCRATCH_DB} '${DUMP_PATH}'" \
  || fail "pg_restore did not complete cleanly"

# ── 3. Assert the restore is actually populated ─────────────────────────────
# An empty-but-valid restore is the failure mode a naive check misses.
query() { as_pg "psql -h 127.0.0.1 -p ${SCRATCH_PORT} -U postgres -d ${SCRATCH_DB} -tAc \"$1\""; }

for table in users invitations templates; do
  count=$(query "SELECT count(*) FROM ${table};" 2>/dev/null) \
    || fail "table \`${table}\` is missing from the restored database"
  log "  ${table}: ${count} rows"
  [ "${count}" -gt 0 ] || fail "table \`${table}\` restored empty"
done

# ── 4. Media: do the files the database points at actually exist? ───────────
log "restoring media snapshot"
if restic restore --tag media latest --target "${MEDIA_RESTORE}" >/dev/null 2>&1; then
  missing=0
  checked=0
  # Sample rather than exhaustively check — this is a smoke test for the
  # DB-first ordering, not a full referential audit.
  for filename in $(query "SELECT filename FROM media WHERE filename IS NOT NULL LIMIT 25;"); do
    checked=$((checked + 1))
    find "${MEDIA_RESTORE}" -name "${filename}" -print -quit | grep -q . || {
      missing=$((missing + 1))
      log "  MISSING: ${filename}"
    }
  done
  log "  media: checked ${checked} referenced files, ${missing} missing"
  # Non-fatal: a handful of orphans is the *expected* direction of drift given
  # the DB-first ordering. A large fraction missing means the ordering broke.
  if [ "${checked}" -gt 0 ] && [ "${missing}" -gt $((checked / 5)) ]; then
    fail "${missing}/${checked} referenced media files absent — check the DB-first ordering in backup.sh"
  fi
else
  log "  WARNING: no media snapshot found in the repository"
fi

elapsed=$(( $(date +%s) - started ))
echo
echo "[restore-test] PASSED in ${elapsed}s"
echo "[restore-test] Record ${elapsed}s as the measured RTO in docs/ops/backups.md."
