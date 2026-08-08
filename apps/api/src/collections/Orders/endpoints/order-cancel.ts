import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Order } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { getUserTeamIds, isAdmin } from '@/utils/content-access'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { OPEN_ORDER_STATUSES, orderSummary } from '../open-order'

const paramsSchema = z.object({ id: z.string() })

/**
 * Lets a customer withdraw their own order.
 *
 * Necessary because the alternative to "wait for confirmation" has to be
 * something the customer can actually do — being told to email support to undo a
 * request they made two clicks ago is not a flow. `orders` is otherwise
 * admin-only to write, so this endpoint is the one narrow hole, and it is narrow
 * in three ways:
 *
 * - **Only open orders.** A `paid` order is money that arrived; unwinding it is a
 *   refund, which is an operator decision with a policy attached. A `canceled` or
 *   `refunded` order is already terminal.
 * - **Only `status`.** Nothing else on the row can be touched, so this cannot
 *   become a way to edit an amount.
 * - **Only the buyer's side.** The requester, a member of the buying team, or an
 *   admin. A seller cannot cancel an order against them.
 */
export const OrderCancelHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const currentUser = authNormalize(req.user)?.user
  if (!currentUser) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)

    const order = (await payload.findByID({
      collection: 'orders',
      id: params.id,
      depth: 1,
      overrideAccess: true,
      req,
    })) as Order

    if (!isAdmin(currentUser.roles)) {
      const isRequester = relId(order.requestedBy) === currentUser.id
      const teamId = relId(order.team)
      const memberOf = teamId ? await getUserTeamIds(req, currentUser.id) : []
      // 404, not 403 — someone else's order should not be confirmed to exist.
      if (!isRequester && !(teamId && memberOf.includes(teamId))) return notFound()
    }

    if (!(OPEN_ORDER_STATUSES as readonly string[]).includes(order.status)) {
      return badRequest(
        order.status === 'paid'
          ? 'This order has already been paid. Contact us if you need a refund.'
          : `This order is already ${order.status}.`,
      )
    }

    const canceled = (await payload.update({
      collection: 'orders',
      id: order.id,
      // Deliberately only the status. Note this does NOT go through the
      // provisioning hook, which fires on `→ paid` alone.
      data: { status: 'canceled' },
      overrideAccess: true,
      req,
    })) as Order

    return Response.json(orderSummary(canceled), { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()
    payload.logger.error({ err }, 'Failed to cancel an order')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
