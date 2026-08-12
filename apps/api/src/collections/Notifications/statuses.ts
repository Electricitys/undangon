/**
 * Read state.
 *
 * A closed two-value set with no transition graph, so — like `WISH_STATUSES` — a
 * real Postgres enum. Adding a value needs a migration, and there will never be a
 * third: "dismissed" is a delete, not a status.
 */
export const NOTIFICATION_STATUSES = ['unread', 'read'] as const

export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number]

/**
 * What happened. **Deliberately a `text` column, not a `select`** — the one enum
 * in this collection that is not an enum.
 *
 * `NOTIFICATION_STATUSES` above is a `select` because it is a genuinely closed
 * set. This is the opposite: `docs/ROADMAP.md` already names four more triggers
 * (RSVP digests, wish digests, term expiry, quota warnings), and an enum column
 * would turn each of them into a schema migration for no gain. Nothing queries a
 * *range* of events, the icon lookup is a client-side map either way, and
 * `notify()` validates against this tuple — so the column being `text` costs
 * nothing on the write path.
 *
 * The recipient of each is stated here because it is the thing most easily got
 * wrong at the call site: an order alert goes to operators, whose space is not the
 * buyer's space.
 */
export const NOTIFICATION_EVENTS = [
  'order_received', // → platform admins
  'order_paid', // → the requester
  'order_canceled', // → the requester
  'join_request_received', // → the team owner
  'join_request_decided', // → the requester
  'team_member_added', // → the added user
] as const

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number]

/** Guards a value arriving from anywhere other than a literal in this repo. */
export const isNotificationEvent = (value: unknown): value is NotificationEvent =>
  typeof value === 'string' && (NOTIFICATION_EVENTS as readonly string[]).includes(value)
