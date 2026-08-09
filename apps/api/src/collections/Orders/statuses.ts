/**
 * What an order is for. All three are recorded and provisioned identically —
 * a customer asks, an operator confirms the transfer, and `afterChange` hands
 * out whatever the order bought.
 *
 * `seat_addon` is the only one that carries a `quantity`, and the only one that
 * modifies an entitlement the team already has rather than granting a new one.
 *
 * Adding a value requires a migration: this is a real Postgres enum.
 */
export const ORDER_TYPES = ['subscription', 'template_purchase', 'seat_addon'] as const

export type OrderType = (typeof ORDER_TYPES)[number]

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
 * Default platform cut on a marketplace sale, in percent. Overridable per
 * template once listings ship (Phase 2); until then every purchase uses this.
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
