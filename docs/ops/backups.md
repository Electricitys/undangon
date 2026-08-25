# Backups and restore

Nightly encrypted backups of the database and uploaded media to S3-compatible object storage, via
[restic](https://restic.net/), run by the `backup` sidecar in the compose stack.

| | |
| --- | --- |
| **RPO** (max data loss) | 24 hours — one nightly run at 01:15 WIB |
| **RTO** (measured) | _to be filled in from the first production restore drill — see [Restore drill](#restore-drill)_ |
| **Retention** | 7 daily · 5 weekly · **no monthly** — max age ~35 days, matching the public promise |
| **Scope** | Postgres (logical dump) + `/srv/undangon/media` |
| **Not covered** | Container images (rebuildable from a git tag), the `.env` file (**back this up yourself**) |

> **`RESTIC_PASSWORD` is a single point of total loss.** The repository is encrypted with it; lose
> it and every backup is permanently unreadable ciphertext. No support path, no recovery. Store it
> in a password manager *and* offline, and note that a backup of `.env` on the
> same VPS does not count.

## Design

### Never file-copy a running PGDATA

Tarring a live Postgres data directory produces a torn copy that may simply not restore. The job
uses `pg_dump` against the running server instead — and the backup container does not mount the
postgres volume at all, so it cannot make that mistake.

### Database first, media second

The two steps are not atomic with respect to each other. Media-first would let a file uploaded
between them be captured as a `media` row with no file behind it — a broken invitation on restore.
Database-first leaves an orphaned file instead, which nothing notices.

### The dump is written to a file, not piped

`pg_dump | restic backup --stdin` looks cleaner and needs no disk, but it is wrong: restic commits
the snapshot as the stream ends, so a `pg_dump` that dies partway still produces a **stored
snapshot** of a truncated dump. `pipefail` makes the script exit non-zero, but the junk is already
in the repository — and it then counts towards `--keep-daily`, so it can push a real backup out of
the retention window.

This was verified, not theorised: the streaming form left a **0-byte snapshot tagged `db`** behind
when `pg_dump` failed on a bad password. Writing to a file and checking its size first makes that
class of failure impossible.

### Failure detection is the absence of a ping

`backup.sh` runs under `set -e` and pings `HEALTHCHECK_URL` only on the last line, after everything
has succeeded. An external monitor (healthchecks.io, Uptime Kuma) alerts when that ping **fails to
arrive** — which also covers the container being dead, the stack being down, or the host being
gone. A backup that fails silently is indistinguishable from one that works, so there is no
"log a warning and carry on" path anywhere in the script.

Without `HEALTHCHECK_URL` set, the job says so loudly on every run.

## Schedule

| Job | When (UTC) | When (WIB) |
| --- | --- | --- |
| `backup.sh` | 18:15 daily | 01:15 daily |
| `check.sh` | 20:00 Sunday | 03:00 Monday |

`check.sh` runs `restic check --read-data-subset=5%`: structure every time plus a rotating sample of
real pack data. It proves the repository is still *readable*; only the restore drill proves the
dump still *loads*.

## Operations

All commands run from the repo root on the VPS.

```bash
# Back up right now
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  run --rm backup /usr/local/bin/backup.sh

# What is in the repository
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  run --rm backup restic snapshots

# Integrity check now
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  run --rm backup /usr/local/bin/check.sh
```

## Restore drill

**This — not "the backup job ran" — is what makes backups a control.** From
[the compliance roadmap](../compliance/iso-27001-27701-roadmap.md): *"An untested backup is not a
control."*

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml \
  run --rm backup /usr/local/bin/restore-test.sh
```

It restores the newest snapshot into a throwaway Postgres instance *inside the backup container* —
never touching `db` — asserts `users`, `invitations` and `templates` are present **and non-empty**,
cross-checks that files referenced by `media` rows exist in the media snapshot, then tears
everything down and prints the elapsed time.

**Record that time here as the RTO.** Re-run the drill quarterly, and after any change to the
backup job or the database schema.

The drill is designed to fail loudly: verified failing on an empty restore
(`FAILED: table 'users' restored empty`) and on a truncated dump.

## Restoring for real

### Database

```bash
cd /opt/undangon
docker compose -f docker-compose.yml -f docker-compose.prod.yml down web api

# Pull the dump out of the repository
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm \
  -v /tmp/restore:/restore backup \
  sh -c 'restic dump --tag db latest /tmp/undangon-db.dump > /restore/db.dump'

# Load it. --clean drops existing objects first; take a manual dump before this
# if the current state has anything you might want back.
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_restore --clean --if-exists --no-owner --no-acl -U postgres -d undangon-db < /tmp/restore/db.dump

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

To restore a specific point instead of the newest, run `restic snapshots --tag db`, then use that
snapshot's ID in place of `latest`.

### Media

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm \
  -v /srv/undangon/media:/restore backup \
  restic restore --tag media latest --target /restore
```

Restore the database **first**, for the same ordering reason the backup uses: an extra file is
harmless, a missing one is a broken page.

### Whole-host loss

1. Provision a new VPS, clone the repo, run `ops/vps-bootstrap.sh`.
2. Recreate `.env` — **including `BACKUP_RESTIC_PASSWORD`**, which is
   why it must exist somewhere other than the box that just died.
3. `IMAGE_TAG=<last good> ./ops/deploy.sh --no-backup` (nothing to back up yet).
4. Restore the database and media as above.
5. Reinstall and repoint the host Cloudflare connector at `http://127.0.0.1:3000`.

## Retention and public promises

Retention is `KEEP_DAILY=7`, `KEEP_WEEKLY=5`, `KEEP_MONTHLY=0` — a maximum snapshot age of about
**35 days**. Set as `BACKUP_KEEP_*` in `.env`, defaulted in `ops/backup/backup.sh`.

That number is fixed by two public pages, not by taste:

- **Privacy policy** (`app/(public)/(legal)/privacy-policy/page.tsx`) — the retention table says
  backups are kept *"Up to 35 days on a rolling cycle — a deletion reaches backups as they age
  out."*
- **Security** (`app/(public)/(legal)/security/page.tsx`) — *"a rolling cycle with a retention
  window of **35 days**"*.

Monthly snapshots are therefore **deliberately zero**. Keeping six of them (a common default, and
what this job was first written with) would hold deleted personal data for roughly six months while
telling users it is gone in 35 days. Under UU PDP No. 27/2022 that is a misrepresentation, and the
deletion promise is the specific thing it breaks — not merely a longer-than-expected retention.

**Change these and the pages together, never one alone.** Per [CLAUDE.md](../../CLAUDE.md), a
public page must not promise a control that does not exist; the inverse — retaining longer than the
page admits — is the same failure pointed the other way.

## What is deliberately not done

- **No point-in-time recovery.** WAL archiving (pgBackRest, wal-g) would cut the RPO from 24 hours
  to minutes, at the cost of real operational complexity. Not justified at current volume — revisit
  when losing a day of invitations stops being merely annoying.
- **No second destination.** One off-box S3 repository. A second provider would protect against
  that provider failing; bucket versioning plus object lock is the cheaper first step.
- **Secrets are not backed up.** `.env` is deliberately outside this job's reach — and since it now
  lives in the checkout, where `git clean -xdf` would delete it, keeping a copy off the box matters
  more than it did.
  Copy it somewhere safe by hand.
