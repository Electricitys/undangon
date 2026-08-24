#!/bin/sh
#
# Weekly integrity check.
#
# `restic backup` succeeding only proves data was *sent*. This proves it can
# still be *read*: structure every time, plus a rotating 5% sample of actual
# pack data. A full --read-data would re-download the entire repository weekly,
# which costs real egress for little extra signal.
#
# This is the cheap continuous check. It does not replace restore-test.sh,
# which is the one that proves the dump actually loads into a database.

set -eu

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY is required}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD is required}"

log() { echo "[check] $(date -u '+%Y-%m-%dT%H:%M:%SZ') $*"; }

log "verifying repository structure and a 5% data sample"
restic check --read-data-subset=5%
log "repository OK"

if [ -n "${HEALTHCHECK_CHECK_URL:-}" ]; then
  wget --quiet --tries=3 --timeout=10 --output-document=/dev/null "${HEALTHCHECK_CHECK_URL}" || \
    log "WARNING: healthcheck ping failed (the check itself passed)"
fi
