import type { CollectionAfterChangeHook } from 'payload'
import type { Order } from '@/payload-types'
import { notify } from '@/utils/notify'
import { relId } from '@/utils/rel-id'
import { authNormalize } from '@/utils/user-normalize'
import type { OrderType } from './statuses'

/** What an operator reads in the queue, spelled the way the admin list spells it. */
const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  subscription: 'Subscription',
  template_purchase: 'Template purchase',
  block_purchase: 'Block purchase',
  block_pack_purchase: 'Block pack purchase',
  seat_addon: 'Seat add-on',
  team_create: 'New team',
}

/**
 * Amount for a notification body. Whole units, no decimals — IDR has no
 * sub-currency in practice and this is a glance, not an invoice.
 */
const formatAmount = (order: Order): string => {
  const units = Math.round((order.amountCents ?? 0) / 100)
  return `${order.currency || 'IDR'} ${units.toLocaleString('en-US')}`
}

const describe = (order: Order): string =>
  `${ORDER_TYPE_LABEL[order.type as OrderType] ?? order.type} · ${formatAmount(order)}`

/**
 * Tells every operator that an order has arrived.
 *
 * This is the alert `docs/RISKS.md#manual-money` asks for by name. Until it
 * existed, a customer's request sat unseen until somebody happened to open
 * `/admin/orders` — with no gateway, the operator *is* the payment system, and an
 * unwatched queue is an unpaid one.
 *
 * A collection hook rather than a line in `POST /orders/request`, for the reason
 * `provisionOnPaid` gives for living here too: an operator can also type an order
 * straight into the admin UI, and a hook covers both doors while an endpoint covers
 * one.
 *
 * `team` is deliberately left unset. The buyer's space is not the operator's
 * space, and stamping it would put a team the recipient is not a member of onto
 * their own notification row.
 */
export const notifyOnOrderCreated: CollectionAfterChangeHook<Order> = async ({
  doc,
  operation,
  req,
}) => {
  if (operation !== 'create') return doc

  await notify(req, {
    event: 'order_received',
    to: { admins: true },
    title: `New order ${doc.orderNumber}`,
    body: `${describe(doc)} · awaiting payment.`,
    url: '/admin/orders',
    dedupe: `order:${doc.id}:received`,
  })

  return doc
}

/**
 * Tells the customer their order was settled.
 *
 * Closes the manual-billing loop from the buyer's side: before this, a paid order
 * became visible only when they next happened to reload `/billing`, which for a
 * transfer confirmed hours later means they simply do not find out.
 *
 * On the **transition edge only**, so editing a paid order's note does not
 * re-announce it — the same guard `beforeChange` uses for `paidAt`. `dedupeKey`
 * makes that guarantee structural rather than merely careful.
 *
 * `refunded` is not notified. It is an operator correction with a conversation
 * already attached, and an unexplained "your order was refunded" in a bell is worse
 * than silence.
 */
export const notifyOnOrderSettled: CollectionAfterChangeHook<Order> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (operation !== 'update') return doc
  if (doc.status === previousDoc?.status) return doc

  const requestedBy = relId(doc.requestedBy)
  if (!requestedBy) return doc

  const actor = authNormalize(req.user)?.user?.id

  if (doc.status === 'paid') {
    await notify(req, {
      event: 'order_paid',
      to: { userIds: [requestedBy] },
      title: `Order ${doc.orderNumber} confirmed`,
      body: `${describe(doc)} · payment received. Your access is active.`,
      url: '/billing',
      dedupe: `order:${doc.id}:paid`,
    })
    return doc
  }

  if (doc.status === 'canceled') {
    await notify(req, {
      event: 'order_canceled',
      to: { userIds: [requestedBy] },
      title: `Order ${doc.orderNumber} canceled`,
      body: `${describe(doc)} · this order is no longer open.`,
      url: '/billing',
      dedupe: `order:${doc.id}:canceled`,
      // Somebody who withdrew their own order via `POST /orders/cancel/:id` does
      // not need telling that they did.
      exclude: actor ? [actor] : undefined,
    })
  }

  return doc
}
