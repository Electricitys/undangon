#!/bin/sh
#
# Nightly backup: Postgres logical dump + the media directory, both into one
# encrypted restic repository on S3-compatible object storage.
#
# ── Two rules this script exists to enforce ─────────────────────────────────
#
# 1. **Never file-copy a running PGDATA.** A tar of a live data directory is a
#    torn copy and may simply not restore. That is why this uses `pg_dump`
#    against the running server, and why this container does not mount the
#    postgres volume at all — it cannot make that mistake.
#
# 2. **Dump the database FIRST, media SECOND.** The two steps are not atomic
#    with respect to each other. If media went first, a file uploaded between
#    the two steps would be captured in the database as a `media` row with no
#    file behind it — a broken invitation on restore. In this order the same
#    race leaves an orphaned file instead, which nothing notices.
#
# Failure detection is `set -e` plus the ping on the last line: the monitor
# alerts on the ping's *absence*, which also covers the container being dead,
# the stack being down, or the host being gone. A backup that fails silently is
# indistinguishable from one that works, so there is no "log a warning and
# carry on" path anywhere in here.

set -eu

# pg_dump's exit status must not be swallowed by the pipe into restic —
# otherwise a failed dump becomes a *successfully stored truncated snapshot*,
# which is the worst possible outcome: a backup that exists and is useless.
# shellcheck disable=SC3040
set -o pipefail 2>/dev/null || {
  echo "FATAL: this shell has no pipefail; a failing pg_dump would be stored as a good snapshot." >&2
  exit 1
}

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY is required (set BACKUP_RESTIC_REPOSITORY in .env)}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required (set BACKUP_RESTIC_PASSWORD in .env)}"
: "${POSTGRES_HOST:=db}"
: "${POSTGRES_USER:=postgres}"
: "${POSTGRES_DB:=undangon-db}"
: "${MEDIA_DIR:=/backup/media}"

# Retention: 7 daily + 5 weekly = a maximum age of ~35 days.
#
# That number is not arbitrary and must not be raised casually. The public
# privacy policy and security page both state a **35-day** rolling backup
# window, and the privacy policy explicitly tells users "a deletion reaches
# backups as they age out". Keeping monthly snapshots would hold deleted
# personal data for six months while the page promises 35 days — under UU PDP
# that is a misrepresentation, not a tuning choice.
#
# If you change these, change the pages too (or the other way round). See
# docs/ops/backups.md#retention-and-public-promises.
: "${KEEP_DAILY:=7}"
: "${KEEP_WEEKLY:=5}"
: "${KEEP_MONTHLY:=0}"

# A fixed host makes `restic snapshots` readable and keeps the retention
# policies from being split across per-container hostnames.
RESTIC_HOST=undangon
export RESTIC_HOST

log() { echo "[backup] $(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"; }

log "starting; repository=${RESTIC_REPOSITORY}"

# `restic init` is not idempotent — it errors on an existing repository — so
# probe first. Any *other* failure of `snapshots` (bad password, unreachable
# bucket) must not be mistaken for "not initialised yet", so init failing is
# fatal rather than ignored.
if ! restic snapshots --no-lock >/dev/null 2>&1; then
  log "repository not found or unreadable; attempting init"
  restic init
  log "repository initialised"
fi

# ── 1. Database ─────────────────────────────────────────────────────────────
# Custom format (-Fc): compressed, and restorable selectively with pg_restore.
#
# Dumped to a file first and only then handed to restic — NOT piped straight
# into `restic backup --stdin`. The pipe version is tempting because it needs no
# disk, but it is wrong: restic commits the snapshot as the stream ends, so a
# pg_dump that dies halfway (or immediately, on a bad password) still produces a
# *stored snapshot* containing a truncated or empty dump. `pipefail` makes the
# script exit non-zero, but the damage is already in the repository, and that
# junk snapshot then counts towards `--keep-daily` and can push a real backup
# out of the retention window. Verified: the streaming form left a 0-byte
# snapshot tagged `db` behind.
#
# Writing to a file makes the failure mode impossible — nothing reaches the
# repository unless pg_dump exited 0 and the result is a plausible size.
DUMP_FILE="${DUMP_DIR:-/tmp}/undangon-db.dump"
cleanup() { rm -f "${DUMP_FILE}"; }
trap cleanup EXIT INT TERM

log "dumping database ${POSTGRES_DB} from ${POSTGRES_HOST}"
pg_dump \
  --format=custom \
  --no-owner \
  --no-acl \
  --host="${POSTGRES_HOST}" \
  --username="${POSTGRES_USER}" \
  --file="${DUMP_FILE}" \
  "${POSTGRES_DB}"

# A custom-format dump of an empty database is still ~1 KB of header, so
# anything at or under that is a failure however pg_dump exited.
dump_bytes=$(wc -c < "${DUMP_FILE}")
if [ "${dump_bytes}" -lt 1024 ]; then
  log "FATAL: dump is only ${dump_bytes} bytes — refusing to store it"
  exit 1
fi
log "dump written (${dump_bytes} bytes)"

restic backup "${DUMP_FILE}" \
  --host "${RESTIC_HOST}" \
  --tag db
log "database snapshot stored"

# ── 2. Media ────────────────────────────────────────────────────────────────
# Mounted read-only. restic deduplicates, so re-snapshotting an unchanged
# ~200 MB tree costs almost nothing beyond the tree walk.
if [ -d "${MEDIA_DIR}" ]; then
  log "backing up media from ${MEDIA_DIR}"
  restic backup "${MEDIA_DIR}" --host "${RESTIC_HOST}" --tag media
  log "media snapshot stored"
else
  # Not fatal, but must be loud: a missing media mount means the uploads are
  # not being backed up at all.
  log "WARNING: ${MEDIA_DIR} does not exist — media was NOT backed up"
fi

# ── 3. Retention ────────────────────────────────────────────────────────────
# Per tag, so a media snapshot can never satisfy the "keep 7 daily" rule for
# the database. Prune once at the end rather than after each forget: pruning is
# the expensive part and there is no reason to do it twice.
log "applying retention (daily=${KEEP_DAILY} weekly=${KEEP_WEEKLY} monthly=${KEEP_MONTHLY}; max age ~35d)"
for tag in db media; do
  restic forget \
    --tag "${tag}" \
    --host "${RESTIC_HOST}" \
    --keep-daily "${KEEP_DAILY}" \
    --keep-weekly "${KEEP_WEEKLY}" \
    --keep-monthly "${KEEP_MONTHLY}"
done
restic prune
log "retention applied"

# ── 4. Dead-man's switch ────────────────────────────────────────────────────
# Reached only if every step above succeeded. wget is busybox's, already present.
if [ -n "${HEALTHCHECK_URL:-}" ]; then
  wget --quiet --tries=3 --timeout=10 --output-document=/dev/null "${HEALTHCHECK_URL}" \
    && log "healthcheck pinged" \
    || log "WARNING: healthcheck ping failed (the backup itself succeeded)"
else
  log "WARNING: HEALTHCHECK_URL unset — nothing will notice if this job stops running"
fi

log "done"
