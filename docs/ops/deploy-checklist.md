# Runbook — pre-deploy checklist

> Gate before any public deploy. Each item links to the risk it closes in
> [`../RISKS.md`](../RISKS.md). Do not skip the legal and secret rows — a policy naming a
> placeholder entity, or a leaked signing key, is worse than a missing feature.

## Secrets & network

- [ ] **Rotate `PAYLOAD_SECRET` and `SERVER_API_KEY`.** The dev values have been exposed in
      terminals and logs. → [RISKS: secrets](../RISKS.md#secrets)
- [ ] **Set `ALLOWED_ORIGINS`** for the target environment. It is empty by default in production,
      and cross-origin credentialed calls fail closed without it. → [RISKS: allowed-origins](../RISKS.md#allowed-origins)
- [ ] **Change the seeded `admin@undangon.com` password** (and set `SEED_*` env vars if you want the
      platform accounts provisioned with chosen credentials).

## Legal identity

- [ ] **Fill the `legal-meta.ts` placeholders** — registered entity name, registration number,
      address, and the `hello@` / `privacy@` / `security@` addresses the documents tell people to
      write to. UU PDP Art. 21 and GDPR Art. 13(1)(a) require the controller's identity to be
      unambiguous, and a published DSAR route that bounces is worse than none.
- [ ] **Confirm the hosting region** and the unconfirmed row on `/sub-processors`.

## Database

- [ ] **Reconcile migrations.** Run `pnpm --filter api payload migrate:status` and baseline any
      migration marked *not run* whose columns already exist (dev push drift). → [`migrations.md`](./migrations.md)
- [ ] **Retire the legacy `studio` plan** if this is an existing deployment adopting the
      individual/team plan lineup. `ensureSeedPlan` never modifies an existing row, so a live
      `studio` keeps its old shape while the seed adds the new tiers. Retire it by hand rather than
      reusing the slug:

      ```sql
      -- Audit first: any row returned is a customer who will hit a wall at renewal.
      SELECT s.id, s.team_id, t.is_personal, p.slug, p.features_seats
      FROM subscriptions s JOIN teams t ON t.id = s.team_id JOIN plans p ON p.id = s.plan_id
      WHERE s.active_key IS NOT NULL AND t.is_personal = true AND COALESCE(p.features_seats,1) > 1;

      -- Then stop new purchases; existing subscribers keep what they have.
      UPDATE plans SET is_active = false, is_public = false WHERE slug = 'studio';
      ```

## Verify

- [ ] Suites green: `pnpm --filter api test:int` · `pnpm --filter @repo/editor exec vitest run` ·
      `pnpm --filter web test:e2e` (run the last alone — shared Postgres).
- [ ] `pnpm --filter web check-types` and `pnpm build`.

## Known gaps to accept knowingly

These are not blockers, but deploy with eyes open — each is in [`../RISKS.md`](../RISKS.md):

- **`keys` has no access control** ([keys-access](../RISKS.md#keys-access)) — the top open item.
- **Rate limiting is per-process** ([wishes](../RISKS.md#wishes-rate-limit),
  [guests](../RISKS.md#guests-rate-limit)) — revisit before running more than one API instance.
- **An order arriving notifies operators in-app only** ([manual-money](../RISKS.md#manual-money)) —
  nothing emails or pages anyone, so somebody must be signed in and watching `/admin/orders`. Decide
  who owns the queue.
- **Notifications are never pruned** ([notification-retention](../RISKS.md#notification-retention)) —
  they hold order numbers and amounts; age-based expiry needs a scheduler.
- **No retention sweep** for guest lists or wishes ([retention-sweep](../RISKS.md#retention-sweep)) —
  needs a scheduler that does not exist yet.
