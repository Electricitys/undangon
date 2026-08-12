# 0008 — Notifications are per-recipient rows, written outside the caller's transaction

- **Status:** Accepted
- **Date:** 2026-08-12
- **Source:** `apps/api/src/collections/Notifications/` · `apps/api/src/utils/notify.ts` ·
  [`../features/notifications.md`](../features/notifications.md)

## Context

Nothing in the product could tell a user that something had happened. An order request sat unseen
until an operator opened `/admin/orders` ([RISKS: manual-money](../RISKS.md#manual-money)), a paid
order was invisible to the buyer until they happened to reload `/billing`, and a join request's
outcome only surfaced the next time the person signed in. With no payment gateway, the operator *is*
the payment system, so an unwatched queue is an unpaid one — manual billing could not be genuinely
load-bearing without this.

There is also no mail transport in the repository, no scheduler, and no realtime channel. So the
question was not only "what is a notification" but "what can honestly be promised".

## Decision

Four choices, each of which had a plausible-looking alternative.

**1. One row per recipient, not event rows plus read receipts.** The event-row model is cheaper on
writes and matches the team-scoped grain of every other collection. It was rejected because
**Payload's `Where` has no anti-join**: "unread for me" becomes `NOT EXISTS (SELECT 1 FROM reads …)`,
which `access.read` cannot express, so the feed and the unread count would both have to become
raw-SQL endpoints — moving every authorization decision out of access control and into hand-written
handler code. Per-recipient rows make the whole authorization story one clause,
`{ recipient: { equals: user.id } }`.

**2. `notify()` writes on its own connection and never throws.** The house pattern is an inline
`afterChange` wrapped in try/catch, but on Postgres that does not isolate anything — a failed INSERT
poisons the transaction and the COMMIT fails regardless of who caught what. An in-transaction version
of this function was built and it broke four unrelated specs: `{ admins: true }` resolves the
operator list and then inserts, and an operator deleted in between turned an FK check into a failed
order.

**3. Therefore this table holds no foreign key to anything a trigger's transaction may have locked.**
A `team` relationship was designed in, built, and removed: `notifyOnMemberAdded` fires from inside an
open `teams` UPDATE, Postgres needs a `FOR KEY SHARE` lock on that row to validate the FK, and the
outer transaction — which cannot commit until the hook returns — is holding a conflicting one. That
is a deadlock, and it hung the suite for 30 seconds before timing out. Nothing read the column; it
was speculative.

**4. `access.read` has no admin short-circuit.** Every other read rule in the repo returns `true` for
an operator. This one does not, deliberately: a notification body quotes somebody else's order number
and amount, no operator task needs to read another person's bell, and "admins see everything" is how
a support convenience becomes a standing privacy hole. Two integration tests pin it, so it cannot be
re-aligned later as a consistency fix.

**Email is a typed no-op with a stored preference and no per-row delivery column.**
`dispatchNotificationEmail` returns the *literal* type `{ sent: false }` — not `boolean` — so a
future `if (result.sent)` narrows to `never` and nobody can claim a send without changing the
signature. `users.notifications.emailEnabled` is genuinely read by `notify()` on every notification,
which is what makes this a seam rather than dead code, and the collection has **no** `emailSentAt` /
`emailStatus` / `emailQueued` column, so no row can record a delivery that never happened.

## Consequences

- The operator queue is watched: an order arriving notifies every operator in-app. Nothing pages or
  emails anyone, so somebody still has to be signed in. → [RISKS:
  manual-money](../RISKS.md#manual-money)
- A notification can survive a primary write that rolled back, leaving a link to something that never
  existed — a stale link on an error path, traded against a failed notification killing a paid order.
  → [RISKS: notify-out-of-transaction](../RISKS.md#notify-out-of-transaction)
- **Adding a relationship to `notifications` is a design decision, not a field addition.** Check
  whether any trigger fires from inside a transaction that writes the referenced table. The surviving
  `recipient` → `users` FK is safe only because none currently does.
- RSVP and wish notifications are deliberately **not** wired: one row per recipient per event means a
  300-guest event would write 300 × N rows and produce a bell nobody reads. Those want a digest, and a
  digest wants a scheduler this repo does not have. The `notify()` signature does not foreclose one —
  coalescing happens before the write.
- No retention: nothing prunes these rows, and they hold order numbers and amounts. → [RISKS:
  notification-retention](../RISKS.md#notification-retention)
- There is no realtime. The badge polls every 60s, so a notification can be up to a minute late; no
  UI copy claims otherwise.
- When transport ships, marketing email needs its **own** flag. `emailEnabled` is a
  transactional/activity preference under performance-of-contract; the privacy policy's "Product news
  and marketing email" row is consent-based and withdrawable, and reusing this one for both would
  turn a service-notice preference into a claimed marketing consent.
