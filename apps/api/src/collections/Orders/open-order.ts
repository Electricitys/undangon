import type { Payload, PayloadRequest } from 'payload'
import type { Order } from '@/payload-types'

/**
 * Statuses that mean "this order is still in play".
 *
 * Only `pending` today, but naming it makes the rule greppable and gives a
 * future `awaiting_verification` somewhere obvious to go.
 */
export const OPEN_ORDER_STATUSES = ['pending'] as const

/**
 * The team's one open order, if it has one.
 *
 * **A team may have at most one order in flight, across every plan.** The
 * original rule was narrower — one per plan — which let a customer stack a
 * Personal and a Studio request and then transfer once, leaving an operator to
 * guess which one the money was for. Since reconciliation is a person matching a
 * bank reference to an order number, ambiguity here is the expensive kind.
 *
 * Runs with `overrideAccess` because callers use it to *refuse* an action, so it
 * has to see the blocking order even when the caller could not read it.
 */
export const findOpenOrder = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<Order | null> => {
  const found = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { team: { equals: teamId } },
        { status: { in: [...OPEN_ORDER_STATUSES] } },
      ],
    },
    sort: '-createdAt',
    limit: 1,
    depth: 1, // populate `plan`, so the caller can name what is blocking
    overrideAccess: true,
    req,
  })

  return (found.docs[0] as Order | undefined) ?? null
}

/**
 * Machine-readable marker on the 409 body, so the client distinguishes "you
 * already have an order" from every other conflict without matching prose.
 */
export const ORDER_ALREADY_OPEN = 'order_already_open'

/** The compact shape both the request and cancel endpoints hand back. */
export const orderSummary = (order: Order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  status: order.status,
  type: order.type,
  amountCents: order.amountCents,
  currency: order.currency,
  createdAt: order.createdAt,
  // Only ever set on a `team_create` order — the space this buys, which does not
  // exist yet and so cannot be named by a relationship.
  teamName: order.teamName ?? null,
  plan:
    order.plan && typeof order.plan === 'object'
      ? { id: order.plan.id, name: order.plan.name, slug: order.plan.slug }
      : null,
})
