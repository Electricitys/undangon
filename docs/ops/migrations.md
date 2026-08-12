# Runbook — database migrations

> Dev uses **schema push**; production uses **migrations**. They drift, and reconciling that drift
> is the single most error-prone operational task in this repo. This is the hard-won detail.

## The two modes

- **Dev** sets `POSTGRES_PUSH=true`, so Payload syncs the schema from code on boot — no migration
  step while iterating. Tests run with `NODE_ENV=test`, where push does **not** apply, so a wave of
  test failures on inserts into unrelated tables usually means the schema is behind the code: run
  the pending migration, or start `pnpm dev` once, before running them.
- **Production** runs committed migrations:

  ```bash
  pnpm --filter api payload migrate:status
  pnpm --filter api payload migrate
  pnpm --filter api payload migrate:create <name>
  ```

## The drift, and why `migrate` hangs

Because dev pushes, committed migrations show as **not run** while their columns already exist.
`payload migrate` against a dev database no longer merely fails — it stops on an interactive
*"you've run Payload in dev mode … data loss will occur, proceed?"* prompt, which also means it
**hangs in any non-interactive context** (CI, scripts, an agent). One migration
(`20260806_141318_media_scopes`) had to be applied to dev as raw SQL for this reason.

**Reconcile (baseline the migrations table) before any deploy.** This gets more expensive with
every migration added — the repo is already ten-plus deep.

## Two workarounds, learned the hard way

1. **The dev-mode prompt** takes `--force-accept-warning` on both `payload migrate` and
   `migrate:create`.
2. **Drizzle's own "created or renamed?" prompts** read raw keypresses, so a plain pipe hangs. Feed
   them through a pty with a slow drip, which accepts the default (*create*, never *rename*) for
   each:

   ```bash
   for i in $(seq 1 200); do printf '\r'; sleep 0.15; done | script -qec "pnpm --filter api payload migrate:create <name>" /dev/null
   ```

## Generate one concern per migration

Dropping something while adding something else is exactly what triggers the rename prompt. That is
why the billing change is two migrations (`…_billing_plans_subscriptions`, then
`…_plans_drop_drafts`) rather than one, and why `…_plan_kind` added a column without touching the
adjacent `audience` enum. Keep each migration additive where you can.

## After changing a collection

Regenerate the types the web app re-exports:

```bash
pnpm --filter api generate:types
```
