# Backup sidecar: Postgres 17 client tools + restic + busybox cron.
#
# Base is postgres:17-alpine so `pg_dump` is guaranteed to be the same major
# version as the server. A newer server than client is the classic way to get
# "server version mismatch" the first time you actually need a restore.
#
# restic arrives as a pinned binary copied from its official image rather than
# via `apk add restic`. Two reasons: the version is then explicit and
# reproducible, and the Alpine package is not available in every build
# environment. The CA bundle is copied along with it so HTTPS to S3 works
# regardless of what the postgres base image happens to ship.
FROM restic/restic:0.18.0 AS restic

FROM postgres:17-alpine

COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --from=restic /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt

COPY backup.sh check.sh restore-test.sh /usr/local/bin/
COPY crontab /etc/crontabs/root

RUN chmod +x /usr/local/bin/backup.sh /usr/local/bin/check.sh /usr/local/bin/restore-test.sh \
  && mkdir -p /root/.cache/restic

# Overrides the postgres base image's entrypoint, which would otherwise try to
# initialise a database cluster. This container only ever runs jobs.
ENTRYPOINT []

# Foreground, log level 8 so cron output reaches `docker compose logs backup`
# instead of being posted to a mailbox that does not exist.
CMD ["crond", "-f", "-d", "8"]
