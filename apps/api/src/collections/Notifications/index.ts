import type { CollectionConfig } from 'payload'
import {
  canCreateNotification,
  canDeleteNotification,
  canReadNotification,
  canUpdateNotification,
  immutableAfterCreate,
} from './access'
import {
  attachNotificationRecipient,
  stampNotificationRead,
} from './hooks'
import { NOTIFICATION_STATUSES } from './statuses'
import { NotificationsReadAllHandler } from './endpoints/notifications-read-all'

/**
 * One thing a person needs to be told, addressed to exactly one person.
 *
 * ## Why one row per recipient
 *
 * The tempting model is one row per *event* plus a `notification-reads` join
 * table: fewer writes, and it matches the team-scoped grain of everything else in
 * this schema. It is rejected for one disqualifying reason — **Payload's `Where`
 * has no anti-join.** "Unread for me" would be `NOT EXISTS (SELECT 1 FROM reads
 * …)`, which `access.read` cannot express, so both the feed and the unread count
 * would have to become raw-SQL endpoints. The moment that happens, access control
 * stops carrying the weight and every authorization decision moves into
 * hand-written handler code — the opposite of how `Wishes` and `TeamJoinRequests`
 * are built.
 *
 * With per-recipient rows the entire authorization story is one clause,
 * `{ recipient: { equals: user.id } }`, which is the property that most needs to
 * be obviously correct here: these bodies quote other people's order numbers.
 *
 * The cost is fan-out, and it is bounded on purpose. Operators are 1–5 rows per
 * order; a team is seat-limited to single digits. The genuinely high-cardinality
 * events — a notification per RSVP, per wish — are **not wired**, because a
 * 300-guest event would write 300 × N rows and a bell nobody reads. Those want a
 * digest, and a digest wants the scheduler this repo does not have. See
 * `docs/ROADMAP.md`.
 *
 * ## Delivery
 *
 * In-app only. There is no mail transport in this repository, so
 * `utils/notify-email.ts` is a typed no-op that **cannot** be mistaken for a
 * sender, and — deliberately — there is **no email column on this collection at
 * all**: no `emailSentAt`, no `emailStatus`, nothing a row could use to claim a
 * delivery that never happened. `users.notifications.emailEnabled` records a real
 * preference that `notify()` really reads, so shipping transport later is one
 * function body plus the migration that introduces those columns *together with*
 * the code that writes them.
 *
 * There is also no realtime: the panel polls an unread count every 60 seconds, so
 * a notification can be up to a minute late. Nothing in the UI claims otherwise.
 */
export const Notifications: CollectionConfig = {
  slug: 'notifications',
  admin: {
    group: 'Platform',
    useAsTitle: 'title',
    defaultColumns: ['title', 'event', 'recipient', 'status', 'createdAt'],
    description:
      'In-app notifications. One row per recipient; nothing here is emailed.',
  },
  access: {
    read: canReadNotification,
    create: canCreateNotification,
    update: canUpdateNotification,
    delete: canDeleteNotification,
  },
  hooks: {
    beforeChange: [attachNotificationRecipient, stampNotificationRead],
  },
  endpoints: [
    // Specific path, and the only one — but keep the convention in place for the
    // next: Payload matches in declaration order, so anything parameterised must
    // come after a literal it could swallow.
    { path: '/read-all', method: 'post', handler: NotificationsReadAllHandler },
  ],
  fields: [
    {
      // **Not `required`** — see `attachNotificationRecipient`, which enforces it.
      // A required relationship would make the user undeletable.
      name: 'recipient',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: { update: immutableAfterCreate },
    },
    // There is deliberately **no `team` relationship here**, and the reason is not
    // aesthetic — it was designed in, built, and then removed because it deadlocks.
    //
    // `notify()` writes on its own connection (see its docblock), so a notification
    // cannot take down the write that triggered it. An FK from this table to
    // `teams` breaks that: `notifyOnMemberAdded` fires from inside an open `teams`
    // UPDATE, Postgres needs a `FOR KEY SHARE` lock on that row to validate the FK,
    // the outer transaction holds a conflicting lock on it, and the outer
    // transaction cannot commit until the hook it is waiting on returns. Two
    // connections, each waiting on the other.
    //
    // Nothing read the column anyway — it was speculative, for a future "activity
    // in this space" filter. When that filter is genuinely built, it can arrive
    // together with the code that reads it, the same rule the email columns get.
    {
      // From `NOTIFICATION_EVENTS`. Deliberately `text` rather than `select` — the
      // reasoning is in `statuses.ts`.
      name: 'event',
      type: 'text',
      index: true,
      admin: { readOnly: true },
      access: { update: immutableAfterCreate },
    },
    {
      // `required` is safe on a scalar; the undeletable-parent trap is a
      // relationship-only problem.
      name: 'title',
      type: 'text',
      required: true,
      access: { update: immutableAfterCreate },
    },
    {
      name: 'body',
      type: 'textarea',
      access: { update: immutableAfterCreate },
    },
    {
      // Panel-relative deep link, e.g. `/admin/orders`.
      //
      // **No relationship to the subject.** Four more nullable FKs, and therefore
      // four more `SET NULL` columns, bought for a query nobody makes — the only
      // subject identity actually needed is for dedupe, and that lives as plain
      // text inside `dedupeKey`. The cost is that this link 404s once the subject
      // is deleted, which is the right trade for a historical record; `Orders`
      // makes the same argument about outliving what it points at.
      name: 'url',
      type: 'text',
      access: { update: immutableAfterCreate },
    },
    {
      // The badge query filters on this. Deliberately not "`readAt IS NULL` means
      // unread": that would make the one query running every 60s for every signed-in
      // user depend on the Refine `operator: "null"` → Payload `exists: false` →
      // Drizzle `IS NULL` translation chain, which is three layers of coincidence
      // for the hottest read in the feature.
      //
      // This is also the *only* field a client may write.
      name: 'status',
      type: 'select',
      options: [...NOTIFICATION_STATUSES],
      defaultValue: 'unread',
      required: true,
      index: true,
    },
    {
      name: 'readAt',
      type: 'date',
      admin: { readOnly: true },
      access: { update: immutableAfterCreate },
    },
    {
      // Stable identity of the underlying event, so a re-fired hook or a double
      // "Mark paid" click is harmless.
      //
      // Nullable-unique, the same idiom as `joinRequestKey`, `teams.personalKey`,
      // `subscriptions.activeKey` and `licenses.licenseKey`: NULLs are distinct in
      // Postgres, so repeatable events simply leave it null and any number of them
      // may accumulate.
      name: 'dedupeKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
      access: { update: immutableAfterCreate },
    },
  ],
}
