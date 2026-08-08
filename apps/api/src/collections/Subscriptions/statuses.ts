/**
 * A subscription's lifecycle — the closed enum behind `subscriptions.status`.
 *
 * There is no payment gateway, so nothing moves these automatically except
 * `expired` (see below) and the order-paid provisioning path. An operator sets
 * the rest by hand from `/admin/subscriptions`.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum
 * types. Mirrored with labels in `apps/web/components/constants.ts`.
 */
export const SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'expired',
] as const

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

/**
 * Statuses that actually grant a plan's entitlements.
 *
 * `past_due` deliberately does *not*: with manual billing, "past due" is an
 * operator saying the transfer never arrived, and a grace period nobody can
 * revoke on schedule is just a free plan with extra steps.
 */
export const LIVE_SUBSCRIPTION_STATUSES = ['trialing', 'active'] as const

export const isLiveStatus = (status?: string | null): boolean =>
  (LIVE_SUBSCRIPTION_STATUSES as readonly string[]).includes(status ?? '')

/** How a subscription came to exist. Only `manual` is reachable today. */
export const SUBSCRIPTION_SOURCES = ['manual', 'comp', 'migration'] as const

export type SubscriptionSource = (typeof SUBSCRIPTION_SOURCES)[number]

/**
 * The derived uniqueness key. Non-null only while the row is live, so Postgres
 * physically prevents a team holding two live subscriptions — the same trick
 * `teams.personalKey` uses, and for the same reason: the app-level
 * find-or-extend in the provisioning hook can always be raced by a second
 * operator clicking "mark paid" at the same moment.
 *
 * NULLs are distinct in Postgres, so a team may keep any number of canceled or
 * expired rows as history.
 */
export const subscriptionActiveKey = (
  teamId: number | string,
  status?: string | null,
): string | null => (isLiveStatus(status) ? `team:${teamId}` : null)
