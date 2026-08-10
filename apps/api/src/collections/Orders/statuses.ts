/**
 * What an order is for. All of them are recorded and provisioned identically —
 * a customer asks, an operator confirms the transfer, and `afterChange` hands
 * out whatever the order bought.
 *
 * `template_purchase` and `block_purchase` are the same transaction over
 * different kinds: both freeze a revenue split at request time and both
 * provision a `licenses` row. They stay separate values rather than one
 * `marketplace_purchase` with a kind column because the type is what an operator
 * reads in the queue, and "what did this person actually buy" should not require
 * a second lookup.
 *
 * `seat_addon` is the only one that carries a `quantity`, and the only one that
 * modifies an entitlement the team already has rather than granting a new one.
 *
 * `team_create` is the only one that brings a row into existence that did not
 * exist when the order was placed: a shared team cannot be created directly
 * (see `Teams.access.ts`), so the order carries a `teamName` and provisioning
 * creates the team together with its subscription. On that type `order.team` is
 * the *payer* — the buyer's personal space — not the team being bought, which
 * has no id yet.
 *
 * Adding a value requires a migration: this is a real Postgres enum.
 */
export const ORDER_TYPES = [
  'subscription',
  'template_purchase',
  'block_purchase',
  'block_pack_purchase',
  'seat_addon',
  'team_create',
] as const

export type OrderType = (typeof ORDER_TYPES)[number]

/** Order types that buy one marketplace item and issue one licence. */
export const PURCHASE_TYPES = [
  'template_purchase',
  'block_purchase',
  'block_pack_purchase',
] as const

export const isPurchaseType = (type?: string | null): boolean =>
  (PURCHASE_TYPES as readonly string[]).includes(type ?? '')

/**
 * An order's lifecycle. There is no gateway, so every transition here is an
 * operator's decision recorded in `/admin/orders`.
 *
 * `pending` is the customer's request; `paid` is the only status that
 * provisions anything. Adding a value requires a migration.
 */
export const ORDER_STATUSES = ['pending', 'paid', 'canceled', 'refunded'] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

/**
 * Default platform cut on a marketplace sale, in percent. Overridable per listing
 * by an admin, on templates and blocks alike; the resolved value is frozen onto
 * the order at request time so changing the cut never re-prices a past sale.
 */
export const DEFAULT_PLATFORM_SHARE_PERCENT = 30

/** Splits a gross amount into the platform's fee and the seller's net. */
export const splitRevenue = (
  amountCents: number,
  platformSharePercent = DEFAULT_PLATFORM_SHARE_PERCENT,
): { platformFeeCents: number; sellerNetCents: number } => {
  const clamped = Math.min(100, Math.max(0, platformSharePercent))
  // Round the fee, derive the net — so the two always sum back to the gross and
  // the platform never keeps a stray cent the seller was owed.
  const platformFeeCents = Math.round((amountCents * clamped) / 100)
  return { platformFeeCents, sellerNetCents: amountCents - platformFeeCents }
}
