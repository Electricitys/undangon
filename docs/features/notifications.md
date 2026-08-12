# Notifications

> **In-app works end to end. Email deliberately does not send.** That split is the feature, not an
> unfinished edge — read [§6](#6-the-email-channel-is-a-typed-no-op) before touching anything near it.
> Decision record: [ADR 0008](../decisions/0008-notifications-per-recipient-out-of-transaction.md).

## 1. What it is for

Before this, nothing in the product could tell anyone that anything had happened. With no payment
gateway the operator *is* the payment system, so an order request sitting unseen in `/admin/orders`
was an unpaid order; a paid one was invisible to the buyer until they happened to reload `/billing`;
and a join request's outcome only surfaced the next time the person signed in. Three separate docs
had recorded that as the most acute gap in manual billing.

## 2. The model — one row per recipient

`notifications` holds one row per **person** who needs telling, not one row per event. The obvious
alternative — event rows plus a `notification-reads` join table — is cheaper on writes and matches
the team-scoped grain of every other collection here, and it was rejected for one disqualifying
reason: **Payload's `Where` has no anti-join.** "Unread for me" is
`NOT EXISTS (SELECT 1 FROM reads …)`, which `access.read` cannot express, so both the feed and the
unread count would have had to become raw-SQL endpoints — which would move every authorization
decision out of access control and into hand-written handler code.

With per-recipient rows the entire authorization story is one clause:

```ts
{ recipient: { equals: user.id } }
```

Fields: `recipient`, `event`, `title`, `body`, `url`, `status`, `readAt`, `dedupeKey`. Notable
absences, each deliberate:

| Not there | Why |
|---|---|
| `team` | An FK to `teams` **deadlocks** — see [§5](#5-why-there-is-no-team-column). |
| A relationship to the subject (order, invitation…) | Four more nullable `SET NULL` columns for a query nobody makes. The only subject identity needed is for dedupe, and that lives as text in `dedupeKey`. A deleted subject leaves a 404ing link, which is the right trade for a historical record. |
| `emailSentAt` / `emailStatus` / `emailQueued` | Nothing may be able to *claim* a delivery that never happened. See [§6](#6-the-email-channel-is-a-typed-no-op). |

`event` is a `text` column rather than a Postgres enum — the one enum-shaped field here that is not
one. `NOTIFICATION_STATUSES` *is* an enum because it is a genuinely closed two-value set; `event` is
the opposite, with four more triggers already named in the roadmap, and nothing queries a range of
events (the icon lookup is a client-side map either way).

Unread is `status === 'unread'`, not `readAt IS NULL`. The latter would make the one query that runs
every 60 seconds for every signed-in user depend on the Refine `operator: "null"` → Payload
`exists: false` → Drizzle `IS NULL` translation chain.

## 3. Access — the one rule with no admin short-circuit

Every other read rule in the repo returns `true` for an operator. `canReadNotification` does not, and
that is the point: a notification body quotes somebody else's order number and amount, no operator
task needs to read another person's bell, and "admins see everything" is how a support convenience
becomes a standing privacy hole. Two integration tests assert an admin gets **zero** rows, so this
cannot later be re-aligned with the others as a consistency fix.

Verified live against a `system-admin` session reading another user's row: `404` by id, `0` docs in a
filtered list, `403` on PATCH and on DELETE.

`status` is the **only** field a client can write. Everything else carries
`access: { update: immutableAfterCreate }` — the same idiom as `wishes`, and load-bearing for the
same structural reason: `access.update` has to admit the recipient so they can mark a row read, and a
collection-level rule cannot see *which* field is being written. Without the field locks, "mark as
read" is also "edit the text of the alert about your own overdue order".

Create is `adminOnly`, so `utils/notify.ts` running with `overrideAccess` is the only writer. Delete
is the recipient's own (dismiss).

## 4. `notify()` — the single seam

```ts
notify(req, {
  event: 'order_received',
  to: { admins: true },          // or { userIds: [...] } | { teamId: n }
  title: `New order ${doc.orderNumber}`,
  body: `${describe(doc)} · awaiting payment.`,
  url: '/admin/orders',
  dedupe: `order:${doc.id}:received`,
  exclude: [actorId],
})
```

It **never throws** and **never runs in the caller's transaction** (`payload.create` is called
without `req`). The house pattern is a try/catch inside an `afterChange`, but on Postgres that does
not isolate anything: a failed INSERT poisons the transaction and the COMMIT fails regardless of who
caught what. An in-transaction version of this function was built, and it broke four unrelated
specs — `{ admins: true }` resolves the operator list and then inserts, and an operator deleted in
between turned an FK check into a failed order.

`{ teamId }` resolves to **all** members, seated or not: `getWritableTeamIds` documents the principle
that read access is deliberately untouched by seats, and a notification is a read.

`dedupe` collisions are checked with a **read** before the insert rather than caught from the unique
index — the index remains the backstop for the read-then-write race, but the normal path never has
to fail. `req.context.skipNotifications` is a server-only escape hatch (`context` is not settable
over HTTP).

## 5. Why there is no `team` column

A `team` relationship was designed in, built, migrated, and removed. `notifyOnMemberAdded` fires from
inside an open `teams` UPDATE; Postgres needs a `FOR KEY SHARE` lock on that row to validate the FK;
the outer transaction is holding a conflicting lock and cannot commit until the hook returns. Two
connections waiting on each other — the test suite hung for 30 seconds and timed out.

**So the constraint is structural, and it will bite the next person adding a field:** `notifications`
may not hold a foreign key to a table that a trigger's transaction might have locked. The surviving
`recipient` → `users` FK is safe only because no trigger currently fires from inside a transaction
that writes that user's row. Check before adding one. → [RISKS:
notify-out-of-transaction](../RISKS.md#notify-out-of-transaction)

## 6. The email channel is a typed no-op

There is no mail transport in this repository — no adapter in `payload.config.ts`, no dependency, no
credentials, no queue. `dispatchNotificationEmail` therefore sends nothing, and it is built so it
cannot be mistaken for something that does:

1. Its return type is the **literal** `{ sent: false }` — not `boolean`. A future
   `if (result.sent)` is code TypeScript narrows to `never`, and nobody can return `sent: true`
   without changing the signature, which is the review that ought to happen.
2. The collection has **no email column at all**, so no row can record a delivery and no report can
   add one up.
3. It logs on every call: `notification-email: NOT SENT — no mail transport is configured`.
4. `/settings` says so to the user's face.

**The preference is genuinely read.** `users.notifications.emailEnabled` (default `false`, because a
default-on switch on a dead channel is the most misleading state available) is loaded by `notify()`
before every dispatch. Verified: toggle on → the NOT-SENT log line appears; toggle off → it does
not; the in-app notification is unaffected either way. That is what makes this a seam rather than
dead code — shipping delivery is one function body plus a config line, with no data migration and no
re-consent.

The `/settings` card is held to three rules that should not be "tidied": a permanent **Not sending
yet** badge, an explanation that is always visible rather than in a tooltip, and an amber warning
rendered **only while the value is `true`** — so the one state that could mislead is the one state
carrying a warning. In-app is shown as a static *On* row, not a switch, because there is nothing to
switch.

When transport ships, three things belong in that same change: the delivery columns (introduced
*with* the code that writes them), bounce handling, and a **separate** marketing-consent flag —
`emailEnabled` is a transactional/activity preference under performance-of-contract, and the privacy
policy's "Product news and marketing email" row is consent-based and withdrawable.

## 7. Triggers

| Event | Recipient | Where |
|---|---|---|
| `order_received` | every operator | `Orders/notifications.ts`, `afterChange` on create — a hook not an endpoint, because an operator can also type an order straight into the admin UI |
| `order_paid` | `order.requestedBy` | same file, on the status-transition edge only |
| `order_canceled` | `order.requestedBy` | same, `exclude`s a buyer who cancelled it themselves |
| `join_request_received` | the team **owner** only | `Teams/endpoints/team-join.ts` — the owner is the only person who can decide |
| `join_request_decided` | the requester | same file; `exclude`s the approver |
| `team_member_added` | the added user | `Teams/notifications.ts`, diffing `previousDoc.members` — covers the add-by-email path, which has no approval step |

`refunded` is not notified: it is an operator correction with a conversation already attached, and an
unexplained "your order was refunded" in a bell is worse than silence.

Approving a join request writes membership *and* settles the request, which would notify the same
person twice. `SKIP_MEMBER_ADDED` is set on `req.context` around that one update and cleared in a
`finally`, so the person is told once — by the notification that knows *why*.

### Not wired, and why

- **RSVP and wishes.** One row per recipient per event means a 300-guest event writes 300 × N rows
  and produces a bell nobody reads. These want a digest, and a digest wants a scheduler. The wish
  trigger is separately booby-trapped: `WishCreateHandler` returns 201 for a honeypot trip *and* for
  a suppressed duplicate, and stores link-bearing wishes as `hidden` — a naive `afterChange` would
  notify on spam.
- **Term expiry, renewal, quota warnings.** A dated warning has to fire when nobody is necessarily
  looking. Scheduler, not channel.
- **A note for whoever wires the deferred two:**
  `app/(auth)/(panel)/invitations/edit/[id]/page.tsx` renders `<Tabs defaultValue="content">`
  uncontrolled, so there is no way to deep-link the Wishes or Guests tab. Add `?tab=` support first,
  or ship a link that opens on the wrong tab.

## 8. The web surface

One custom endpoint, `POST /notifications/read-all`, because it is a bulk write and Payload's REST
bulk update takes a client-supplied `where` — the handler builds the filter from the authenticated
user and never reads one off the request. Everything else uses the collection's own REST surface,
where the access rules carry the authorization: list via `useList`, the unread count via a
`pageSize: 1` id-only read for its `total` (one round trip, one-document payload), mark-read via
`PATCH`, dismiss via `DELETE`.

The bell lives in **`components/refine-ui/layout/panel-header.tsx`** — a new component that replaced
the same `<header>` block copy-pasted **seven times** (the five `refine-ui/views/*-view.tsx` wrappers
plus hand-rolled copies on `/settings` and `/account`). That duplication was precisely why there had
been nowhere to put something every panel screen should have. It is not in the sidebar because
`AppSidebar` is `collapsible="icon"`, so a bell there is either an icon with no room for a count or an
item inside a dropdown — and a badge you must open a menu to see is not a badge.

**There is no realtime.** No `liveProvider`, no socket. The count polls every 60s, with
`refetchIntervalInBackground: false` so a hidden tab does not poll and TanStack's default
`refetchOnWindowFocus` covering return-to-tab. A notification can therefore be up to a minute late,
and nothing in the UI claims otherwise. The feed itself is fetched when the popover opens and never
polled.

Cleaned up alongside: three dead menu items in `nav-user.tsx` (two given real destinations, "Upgrade
to Pro" deleted) and the `onSubmit = () => {}` save button on `/settings` — the same class of defect
as an email toggle that pretends to send, on the very page that now explains why it does not.

## 9. What is not built

- Email delivery (mail transport), and therefore anything reaching somebody not signed in.
- Digests, term-expiry warnings, RSVP/wish notifications — all blocked on a scheduler.
- **Retention.** Nothing prunes these rows and they quote order numbers and amounts. They *are*
  deleted with their recipient (`deleteUserNotifications` on `Users.beforeDelete`), so account
  deletion is clean; age-based expiry is missing. → [RISKS:
  notification-retention](../RISKS.md#notification-retention)
- A seller is not told when their block or template sells.
- No admin visibility into anyone's notifications, by design (§3).
