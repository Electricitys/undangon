# Unit test Plan

## Current coverage

Run with `pnpm test:int` (needs the Postgres container up — the suite uses the **dev**
database, so every fixture is uniquely suffixed and removed in `afterAll`).

| Spec | Covers |
|---|---|
| `users.int.spec.ts` | `users` CRUD |
| `teams.int.spec.ts` | `teams` CRUD + personal-team provisioning (concurrency, DB uniqueness, determinism), owner-derived naming and the legacy `Personal` back-fill (which must not overwrite a name the owner chose) |
| `templates.int.spec.ts` | `templates` CRUD, slug auto-generation |
| `marketplace.int.spec.ts` | the marketplace end to end — **the `templates.data` field gate** (a paid or plan-gated design is withheld from a stranger, served to its owner and to an entitled team), `POST /invitations/from-template` (server-side copy, `state` forced to draft, placeholder seeding, `402` with the price, `via` recorded correctly for free/plan/purchase), the listing lifecycle (incomplete submissions rejected with *every* problem, designers cannot self-approve or set admin-only terms, exclusive needs a price, selling needs a plan that allows it), the anonymous shop endpoints (projection whitelist, listed **and** public only, filter validation, page cap, attribution opt-in), buying (price and revenue split frozen from the listing, licence issued once), and **deletability** — a used, licensed template and a team with billing history can both be removed, leaving the ledger behind |
| `invitations.int.spec.ts` | `invitations` CRUD, tag back-fill |
| `plans.int.spec.ts` | `plans` CRUD, typed `features` group, non-admin read scope, the `isDefault` singleton, the `GET /plans/public` whitelist |
| `entitlements.int.spec.ts` | `resolveTeamEntitlements` — resolution order (subscription → default plan → hardcoded floor), per-team seat override, **lazy expiry** (no scheduler exists), unique one-live-subscription-per-team |
| `orders.int.spec.ts` | `POST /orders/request` (server-computed amount, no client price trust, **one open order per team** — including across different plans — team-membership check, 404 still wins over the conflict), `PATCH /orders/cancel/:id` (requester withdraws and can reorder; outsider gets 404; anonymous 403; a *paid* order is a refund, not a withdrawal), admin-only writes, buyer-side read scope, `→ paid` provisioning (exactly once, idempotent on re-save, renewal extends rather than inserts), revenue split arithmetic |
| `seats.int.spec.ts` | team seats end to end — seat orders (priced server-side, owner-only, refused on a personal team / no live subscription / a plan with no seat price), `→ paid` adding **exactly** the quantity once, purchased seats surviving a plan change, **the read/write split** (an unseated member reads but cannot create, update or upload, while a *seated* member of the same team does all three), the grace window opening and closing, the join link (preview, pending request holding no seat, idempotent asking, owner-only decisions, approval refused past the limit *by `enforceSeatQuota`*, regeneration invalidating the old link), and a team creation refused twice over — by access control, and, for a server-side caller acting for a customer, by the seat count itself |
| `team-purchase.int.spec.ts` | a shared team can only be bought — a customer's direct `POST /teams` is refused while `ensurePersonalTeam` still provisions a private space and an operator can still create one by hand; `type: 'team_create'` orders (name and multi-seat plan required, single-seat plans refused, anonymous 403, billed to the payer's personal space, one open order at a time) and `provisionTeam` on `→ paid` (team + subscription created, seats resolved from the plan, payer's own space untouched, no second team on a re-save, invisible to outsiders) |
| `quotas.int.spec.ts` | the four plan limits at the boundary — invitations, templates, media storage, team seats — plus the admin exemption and the `skipQuotaEnforcement` context flag |
| `media.int.spec.ts` | `media` + `media-thumbnails` uploads, image sizes, mime restrictions |
| `tags.int.spec.ts` | `tags` CRUD, unique slug, `GET /tags/sync-distinct-tags` |
| `blocks.int.spec.ts` | `blocks` CRUD, JSON-schema validation, versions |
| `keys.int.spec.ts` | `keys` API-key collection, `authNormalize` |
| `settings-global.int.spec.ts` | `settings-global` read/update |
| `access-control.int.spec.ts` | team-scoped authorization across templates/invitations |
| `public-endpoints.int.spec.ts` | anonymous `GET /{invitations,templates}/public/:slug` — credential-free, published-only, response whitelist (incl. `contentValues` and the derived `watermark`), plan-driven watermark, no existence oracle |
| `invitation-update-endpoint.int.spec.ts` | `PATCH /invitations/update-invitation/:id` — the editor save path: key pass-through (`data.state`, `fontFamilies`, `contentValues`), no-wipe semantics, authorization, 400 on bad input |
| `guests.int.spec.ts` | the guest list — code assignment (server-generated, unique, never client-chosen, stable across updates), team derivation from the invitation (and a client-supplied `team` ignored), the invitation requirement, team-scoped read/write, the **per-invitation** guest cap and its distinct "no saved guest list" message on a zero-guest plan, `POST /invitations/guests/bulk` (all-or-nothing against the cap, 404 for an invitation the caller cannot write, 403 anonymous), and **deletability** — deleting an invitation removes its guests and does not itself fail |
| `rsvp-public.int.spec.ts` | the anonymous guest endpoints — `GET /invitations/public/:slug/guest/:code` (credential-free, published-only, response whitelist, 404 for an unknown code / the wrong invitation / a draft, throttled open tracking) and `POST /invitations/rsvp/:code`, the system's **first anonymous write**: answers replace rather than accumulate, `partySize` is clamped to the guest's seats rather than rejected, `pending` is refused, and the rate limiter trips |
| `checkin.int.spec.ts` | QR check-in — minting and **rotating** the usher link (rotation revokes), the `guestCheckin` entitlement gate, 404 for an invitation the caller does not own, the account-free usher session (totals only, never the guest list), and scanning: idempotent on a second scan, head count defaulted from the RSVP, door-safe projection, 404 for a guest belonging to another event |
| `wishes.int.spec.ts` | the public wishes wall (*Ucapan & Doa*) — the **first anonymous write with no capability in front of it**: posting with no code at all, self-declared attendance that does **not** touch `guests.rsvp`, the honeypot answering 201 while storing nothing, a link-bearing message quarantined rather than rejected, duplicate suppression, the closed switch, length caps, the rate limiter (a *primary* control here, not a backstop), the public projection leaking no `guest`/`team`/`status`, and moderation — a host can hide and restore a wish but **cannot rewrite its words**, plus the invitation-delete cascade |

Shared fixtures live in `tests/int/helpers.ts` (payload init, users, upload files, `grantTeamPlan`).

> **Why the seat spec asserts the *seated* member.** Seats are enforced on two sides — `enforceSeatQuota`
> blocks growth, `getWritableTeamIds` narrows write access for a team already over its allowance — and the
> second one touches five write paths at once. The dangerous failure is not an unseated member slipping
> through; it is a seated, paying member silently losing the ability to edit. Only the positive assertion
> catches that, so every seat case checks both directions.

> **Why deletability is a test.** Payload emits `ON DELETE SET NULL` for every relationship, so marking one
> `required` quietly makes its parent undeletable — the database refuses to null a NOT NULL column and the delete
> fails with a raw SQL error rather than anything a caller can act on. Six references across billing and the
> marketplace were written that way, which meant a template nobody could remove once it had been used, and a user
> nobody could delete once they had a single order (their personal team is cascaded with them). The fix was to make
> ledger references nullable; the test is what stops it coming back.

> **Why the quota specs assert boundaries.** Every limit test creates right up to the cap and asserts that the
> *next* write is the one that fails. An off-by-one either gives away a free unit or blocks a paying customer, and
> neither is visible from a test that only checks "creating too many throws".

> **Why the 409 detail is asserted inside `errors[0]`.** `@payloadcms/sdk` rejects a non-2xx with a
> `PayloadSDKError` carrying only `message`, `status` and `errors` — every other top-level key of the response
> body is discarded, and the `response` it attaches has already had its stream read. A conflict payload placed
> *beside* `errors` therefore reaches the browser as nothing at all, and the upgrade flow's "you already have an
> order" screen would silently degrade to a generic toast. The assertion in `orders.int.spec.ts` pins that
> contract.

> **Never assert an entitlement against the seeded `free` plan.** It carries `isDefault`, so it is what every
> team without a subscription resolves to, and it is also a row an operator is expected to tune. A spec that says
> "the free plan refuses X" is testing the seed, and starts failing the day someone raises a limit. `grantTeamPlan`
> exists for this: subscribe the fixture team to a throwaway plan whose features the spec states outright.

> **`overrideAccess: false` is required for an access-control assertion.** The Local API defaults it to `true`,
> so a `find` that merely passes `user` runs no access control at all — and a spec written without it passes while
> asserting nothing. This was caught in `guests.int.spec.ts` only because the "another team cannot see these"
> case returned eight rows instead of zero.

> **The suite needs more than vitest's default 5s per test.** Every spec file boots its own Payload (seeds
> included) against one shared Postgres, so a test's wall-clock depends on how many workers are querying beside it.
> `testTimeout`/`hookTimeout` are set to 30s in `vitest.config.mts`; at the default, roughly one run in five failed
> on a *different* suite each time — always a timeout, never a failed assertion.

> **Watch out for shared global state.** The suite runs one Payload per vitest worker against the **dev database**,
> so a spec that mutates a singleton is visible to every other spec running at that moment. `plans.isDefault` is the
> live example: testing that it *is* a singleton necessarily moves it, so `entitlements.int.spec.ts` asserts against
> whichever row currently holds the flag rather than against `free` by name.

> **Why the update-endpoint spec matters.** The custom save endpoints validate with zod, and zod v4
> *strips* unknown keys instead of erroring. Every accepted key has to be spelled out twice — once in
> the schema and once in the `updateData` spread — so a forgotten key fails silently. That is exactly
> how `data.state` came to be dropped, which made `isInvitationPublished` permanently false and left
> every published invitation 404ing at `/i/[slug]`. Add a case here whenever you add a key.

## Services

- [Users](#users)
- [Roles](#roles)
- [Invitations](#invitations)
- [Assets](#assets)
- [Events](#events)
- [Tags](#tags)
- [Licenses](#licenses)
- [Purchases](#purchases)
- [Subscriptions](#subscriptions)
- [Teams](#teams)
- [Transactions](#transactions)
- [Templates](#templates)
- [Template Versions](#template-versions)
- [Plans](#plans)
- [Webhook](#webhook)
- [Jobs](#jobs)

---

### Users

1. CRUD basics: create user, read by ID, patch name/email, soft-delete.
2. Validation: required email, valid email format, unique email, password hash required if local login.
3. Authorization: only self or admin can update profile; only admin can delete.
4. Business: assigning roles works; email verification status.
5. Edge cases: duplicate email, very long name, missing password_hash.
6. Integration: link with `roles`, `subscriptions`, `teams`, `purchases`.

### Roles

1. CRUD basic: create role, read all, update description, delete (if unused).
2. Validation: unique name.
3. Authorization: only admin can manage roles.
4. Business: default role assigned when new user created.
5. Integration: `user_roles` pivot table works correctly (user has multiple roles).

### Invitations

1. CRUD: create invitation, update content, delete invitation.
2. Validation: unique slug per owner, required title/template_id.
3. Authorization: only owner or team can edit, admin can override.
4. Business: public/private flag works (visibility in `find`).
5. Edge: invalid JSON in `data`/`meta`, missing template_id.
6. Integration: links to `templates`, used in `jobs` (render invitation).

### Assets

1. CRUD: upload asset, get asset, update metadata, delete asset.
2. Validation: mime_type required, file size > 0.
3. Authorization: only owner can manage, public flag controls read.
4. Business: link asset as cover/thumbnail of template, invitation assets.
5. Edge: unsupported file type, large file size.
6. Integration: used in `templates` + `invitations`.

### Events (Activity Logs)

1. CRUD: append event, fetch by actor/subject.
2. Validation: must have type, actor_id optional for system.
3. Authorization: only admin can see all events, user sees own activity.
4. Business: event payload stored as JSON, timestamp order works.
5. Edge: large payload, unknown type.
6. Integration: triggered by action in other services (create template -> event logged).

### Tags

1. CRUD: create tag, list tags, update name/slug, delete.
2. Validation: uniques slug, lowercase slug format.
3. Authorization: only admin can create/edit.
4. Business: many-to-many with `template`.
5. Edge: duplicate name/slug.
6. Integration: search templates by tag.

### Licenses

1. CRUD: issue license, fetch license, revoke license.
2. Validation: template_id & grantee_id required.
3. Authorization: only system/payment flow can create.
4. Business: license type(`single_use`, `multi_use`, etc.) enforced.
5. Edge: invalid template reference, expired licese.
6. Integration: created from `purchases`, used to unlock templates for users.

### Purchases

1. CRUD: create purchase record, fetch by buyer, update status.
2. Validation: license_id required, curreny valid.
3. Authorization: only buyer or admin can view.
4. Business: purchase status lifecycle (`pending` -> `succeeded` -> `refunded`).
5. Edge: double purchase of same template, invalid license reference.
6. Integration: triggers `transactions`, creates `licenses`.

### Subscriptions

1. CRUD: create subscriptions, read active, cancel subscription.
2. Validation: plan_id required, must be valid plan.
3. Authorization: only owner/admin can manage.
4. Business: status lifecycle (`trialing` -> `active` -> `past_due` -> `canceled`).
5. Edge: overlapping subscription, expired trial.
6. Integration: Stripe webhook updates status, entitlements checked when accessing premium templates.

### Teams

1. CRUD: create team, update name, delete team.
2. Validation: owner_id required.
3. Authorization: only owner/admin can update/delete.
4. Business: team_members pivot works; roles inside team (owner, editor, viewer).
5. Edge: owneer leaves team, duplicate team name.
6. Integration: team templates, invitations, billing (shared plan).

### Transactions

1. CRUD: record transaction, fetch by user.
2. Validation: purchase_id required, amount_cents > 0.
3. Authorization: only involved parties or admin can view.
4. Business: platform fee calculation in meta, credit/debit distinction.
5. Edge: negative abount, currency mismatch.
6. Integration: linked to `purchases` -> `licenses` -> `payouts`.

### Templates

1. CRUD: create Template, update content, delete template.
2. Validation: owener_id required, visibility valid (`private/public/marketplace`).
3. Authorization: only owner/team can edit, public visible to all.
4. Business: premium flag + price works, publishing sets `published_at`.
5. Edge: large `editor_state` JSON, invalid JSON.
6. Integration: linked with `tags`, `assets`, `template_versions`.

### Template Versions

1. CRUD: create version, fetch versions, update changelog.
2. Validation: template_id required, version_number auto-increment.
3. Authorization: only admin can manage.
4. Business: plan featurs grant entitlements (e.g. premium tempaltes).
5. Edge: changing price in active plan, missing currency.
6. Integration: linked to subscriptions.

### Webhooks

1. CRUD: log webhook event, mark processed.
2. Validation: provider and event_type required.
3. Authorization: only system can insert.
4. Business: idempotency check (don't process same event twice).
5. Edge: invalid payload, replayed event.
6. Integration: Stripe events update `purchases` and `subscriptions`.

### Jobs

1. CRUD: create job, fetch status, update attempts, mark done.
2. Validation: type required, invitation_id optional.
3. Authorization: only system/worker can update.
4. Business: retry logic, max attempts, queued -> processing -> complete/failed.
5. Edge: payload too large, invalid type.
6. Integration: render jobs tied to invitation/assets.
