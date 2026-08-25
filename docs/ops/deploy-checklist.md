# Runbook — pre-deploy checklist

> **How to deploy** is now written down: [`deployment.md`](./deployment.md) (topology, first
> deploy, rollback, the environment-variable reference), [`backups.md`](./backups.md) (RPO/RTO,
> restore procedure) and [`troubleshooting.md`](./troubleshooting.md). This file stays the *gate* —
> what must be true before you run `ops/deploy.sh` at all.
>
> Several items below are now enforced in code rather than by memory: `ops/deploy.sh` refuses to
> deploy with `PAYLOAD_SECRET`, `POSTGRES_PASSWORD` or `ALLOWED_ORIGINS` still at their development
> values, and takes a verified backup before it runs migrations.

> Gate before any public deploy. Each item links to the risk it closes in
> [`../RISKS.md`](../RISKS.md). Do not skip the legal and secret rows — a policy naming a
> placeholder entity, or a leaked signing key, is worse than a missing feature.

## Security — fix before a public URL

- [ ] **Close the stored XSS on `contentValues`.** A `{type:"data-variable"}` bound to a text
      component's `content` is emitted **verbatim** by `withContentValues`, `contentValues` is
      customer-supplied and validated only as `z.record(z.string(), z.unknown())`, and `/i/[slug]`
      injects the result with `dangerouslySetInnerHTML`. So a customer can publish an invitation
      that runs script in **every guest's browser, first-party on our own origin** — and some
      guests are signed-in users. This is a **gate, not a known gap**: it is the one open item that
      turns a launch into an incident. Needs a decision (escape on the API write path, or at the
      merge point) before it needs code, and a test that renders through
      `renderProjectData(pd, { env: 'production', contentValues })` rather than `getHtml`.
      → [RISKS: content-values-unescaped](../RISKS.md#content-values-unescaped)
- [ ] **Give `keys` an access rule.** It declares none, so Payload's default (`Boolean(user)`)
      applies and any authenticated user can read and mutate every API-key row, including other
      people's. One `access.ts` in the shape the other collections already have.
      → [RISKS: keys-access](../RISKS.md#keys-access)

## Secrets & network

- [ ] **The host proxy terminates TLS.** Cloudflare (or whatever fronts the stack) now runs on the
      host, so nothing in this repository can check this. Three public pages and the DPA's Art. 32
      summary all state that traffic is encrypted in transit, and the session cookie is `Secure` —
      over plain HTTP login breaks *and* those statements become false.
      → [ADR 0051](../decisions/0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md)
- [ ] **The host proxy routes only `web`.** `security/page.tsx` states that browser requests reach
      the API through the web app's own origin, which is what makes the session cookie first-party.
      Do not route `api`, `db` or `font-source`.
- [ ] **`web` is published on `127.0.0.1`, not `0.0.0.0`.** Confirm with
      `dc ps --format '{{.Service}}  {{.Ports}}'` — only `web` should show a port, and it must be
      loopback-bound. `ufw` does **not** catch a mistake here: Docker writes iptables rules directly
      and bypasses it, so a `0.0.0.0` binding is internet-facing while the firewall reports
      deny-all-inbound.
- [ ] **`.env` is mode 600, and a copy exists off the box.** It holds every secret now, it lives in
      the checkout, and it is gitignored — so `git clean -xdf` deletes it.
- [ ] **Rotate `API_PAYLOAD_SECRET` and `WEB_SERVER_API_KEY`.** The dev values have been exposed in
      terminals and logs. → [RISKS: secrets](../RISKS.md#secrets)
- [ ] **Set `API_ALLOWED_ORIGINS`** for the target environment. It is empty by default in production,
      and cross-origin credentialed calls fail closed without it. → [RISKS: allowed-origins](../RISKS.md#allowed-origins)
- [ ] **Set `API_SEED_ADMIN_PASSWORD` before the first deploy.** In production the seed refuses to
      create a known-password superuser, so leaving it unset on a fresh database means **no admin
      account exists at all**. Change `API_SEED_ADMIN_EMAIL` off the `admin@undangon.com` default too.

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

## Marketplace — settle what the closed shop cannot serve

Per-item sales are refused while `MARKETPLACE_PAID_ITEMS` is off
([ADR 0016](../decisions/0016-per-item-sales-closed-until-payouts.md)). Nothing in a row's stored
data says so, which means an item listed as `exclusive` beforehand still renders a price and a Buy
button the API now refuses.

- [ ] **Audit priced listings** and, with each designer, either convert them to `free`/`included`
      or take them down. Do it **through `PATCH /<slug>/listing/:id`**, not in SQL, so the
      versioned `_templates_v` / `_blocks_v` mirrors stay consistent. Both moves work with the flag
      off; only creating and advertising a priced listing are refused.

      ```sql
      SELECT 'template' AS kind, id, title, listing_status, listing_price_cents
        FROM templates   WHERE listing_model = 'exclusive' AND listing_status <> 'none'
      UNION ALL SELECT 'block', id, title, listing_status, listing_price_cents
        FROM blocks      WHERE listing_model = 'exclusive' AND listing_status <> 'none'
      UNION ALL SELECT 'pack',  id, title, listing_status, listing_price_cents
        FROM block_packs WHERE listing_model = 'exclusive' AND listing_status <> 'none';
      ```

- [ ] **Cancel orphaned purchase orders** and tell the buyers — a `pending` one can no longer be
      re-raised if it is cancelled by mistake, so read before writing:

      ```sql
      SELECT id, order_number, type, amount_cents, requested_by
      FROM orders
      WHERE status = 'pending'
        AND type IN ('template_purchase','block_purchase','block_pack_purchase');
      ```

- [ ] **Retune the content-field presets, if the shipped vocabulary is not yours.**
      `20260819_073940_add_content_field_presets` creates the table; the seed fills one row per
      event category on first boot and, like `ensureSeedPlan`, **never updates an existing row**.
      They are the fields every new template of that category is created declaring, so they are
      the thing to edit — in `/admin/collections/content-field-presets`, reachable from a link on
      `/admin/marketplace` — rather than a constant to redeploy. Two rules the admin form does not
      enforce: a field `name` that no longer matches what the seeded starter blocks bind to
      (`brideName`, `groomName`, `eventDate`, `brideParents`, `groomParents`, `quoteText`,
      `quoteSource`) makes those blocks render blank with no error, and a repeater's
      `defaultRows` needs **two or more** rows.

- [ ] **Fix the plan copy on a live database.** `ensureSeedPlan` never modifies an existing row, so
      the reworded *"Daftarkan template & blok di marketplace"* label and the Profesional
      tagline/description reach fresh installs only. On an existing deployment, edit them in
      `/admin/collections/plans` — a tier sold on *"Jual template"* while per-item sales are closed
      is a paid plan advertising a transaction that cannot complete.

## Verify

- [ ] Suites green: `pnpm --filter api test:int` · `pnpm --filter @repo/editor exec vitest run` ·
      `pnpm --filter web test:e2e` (run the last alone — shared Postgres).
- [ ] `pnpm --filter web check-types` and `pnpm build`.

## Known gaps to accept knowingly

These are not blockers, but deploy with eyes open — each is in [`../RISKS.md`](../RISKS.md):

- **Rate limiting is per-process** ([wishes](../RISKS.md#wishes-rate-limit),
  [guests](../RISKS.md#guests-rate-limit)) — revisit before running more than one API instance.
- **An order arriving notifies operators in-app only** ([manual-money](../RISKS.md#manual-money)) —
  nothing emails or pages anyone, so somebody must be signed in and watching `/admin/orders`. Decide
  who owns the queue.
- **Notifications are never pruned** ([notification-retention](../RISKS.md#notification-retention)) —
  they hold order numbers and amounts; age-based expiry needs a scheduler.
- **No retention sweep** for guest lists or wishes ([retention-sweep](../RISKS.md#retention-sweep)) —
  needs a scheduler that does not exist yet.
