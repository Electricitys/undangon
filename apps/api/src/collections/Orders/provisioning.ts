import type { CollectionAfterChangeHook, Payload, PayloadRequest } from 'payload'
import type { Order, Plan } from '@/payload-types'
import { relId } from '@/utils/rel-id'
import {
  INTERVAL_MONTHS,
  planEntitlements,
  planSpaceMismatch,
  type PlanInterval,
} from '@/collections/Plans/features'
import { findLiveSubscription } from '@/collections/Subscriptions/live'
import { licensedItem, licenseKey } from '@/collections/Licenses'
import { isPurchaseType } from './statuses'

/** `currentPeriodEnd` for a plan bought now, or extended from an existing end. */
const nextPeriodEnd = (interval: PlanInterval, from?: string | null): string | null => {
  const months = INTERVAL_MONTHS[interval]
  if (months == null) return null // perpetual — the free tier

  // Extend from the later of "now" and the existing end, so renewing early adds
  // time rather than throwing the remainder away.
  const now = new Date()
  const base = from ? new Date(from) : now
  const start = base.getTime() > now.getTime() ? base : now

  const end = new Date(start)
  end.setMonth(end.getMonth() + months)
  return end.toISOString()
}

/**
 * Grants the subscription an order paid for.
 *
 * `teamId` is passed rather than read off `order.team` because the two are not
 * always the same team: on a `team_create` order `order.team` is the *payer's*
 * personal space and the subscription belongs to the team that was just created.
 *
 * Renewing or upgrading has to go through the live row rather than inserting a
 * second one, because `subscriptions.activeKey` is unique per team — an insert
 * would hit the index instead of extending the term. Same plan → extend; new
 * plan → replace in place, which also preserves the row's history rather than
 * leaving a canceled orphan for every upgrade.
 */
const provisionSubscription = async (
  payload: Payload,
  order: Order,
  teamId: number | null | undefined,
  req: PayloadRequest,
): Promise<void> => {
  const planId = relId(order.plan)
  if (!teamId || !planId) return

  const plan = (await payload.findByID({
    collection: 'plans',
    id: planId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Plan

  // `POST /orders/request` has already refused this shape, but an operator can
  // type an order straight into `/admin/orders` and never touch that endpoint.
  // A grant is the last place it can be stopped, and stopping it here leaves the
  // order pending rather than half-provisioned — `provisionOnPaid` re-throws and
  // the transaction rolls the status back.
  const space = await payload
    .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
    .catch(() => null)
  const mismatch = space ? planSpaceMismatch(plan, Boolean(space.isPersonal)) : null
  if (mismatch) {
    throw new Error(
      `Order ${order.orderNumber} cannot be provisioned: ${mismatch} ` +
        `Change the order's plan or its team, then mark it paid again.`,
    )
  }

  const existing = await findLiveSubscription(payload, teamId, req)
  const interval = (plan.interval ?? 'free') as PlanInterval
  const samePlan = existing && relId(existing.plan) === planId

  const data = {
    team: teamId,
    plan: planId,
    status: 'active' as const,
    source: 'manual' as const,
    order: order.id,
    currentPeriodEnd: nextPeriodEnd(
      interval,
      samePlan ? existing?.currentPeriodEnd : undefined,
    ),
    // Carried explicitly. Seats the team *paid for* live on this row, and an
    // update that omits the key preserves them only by accident — the moment this
    // branch creates a new row instead (a plan change), they would be silently
    // deleted. Someone who bought five seats and then upgraded would lose them
    // with no record of why.
    ...(existing?.seats != null ? { seats: existing.seats } : {}),
  }

  if (existing) {
    await payload.update({
      collection: 'subscriptions',
      id: existing.id,
      data,
      overrideAccess: true,
      req,
    })
  } else {
    await payload.create({ collection: 'subscriptions', data, overrideAccess: true, req })
  }

  await clearSeatGrace(payload, teamId, req)
}

/**
 * Creates the shared team a `team_create` order paid for, then subscribes it.
 *
 * **This is the only way a shared team comes into existence for a customer.**
 * `canCreateTeam` refuses direct writes, so the gate is not a banner the client
 * could skip — the row genuinely does not exist until an operator confirms the
 * transfer. The team is created first and the subscription attached to it second,
 * in that order, because a subscription needs a team to point at; both land in
 * the same transaction as the order's `→ paid` update, so a failure anywhere
 * leaves the order pending rather than half-provisioned.
 *
 * Re-running is a no-op: the existing team is found by `originOrder` and only its
 * subscription is re-asserted (itself idempotent). Two operators clicking "Mark
 * paid" at the same instant are handled a level lower, by the unique index on
 * `teams.originOrder` — the loser's transaction aborts and rolls back, leaving
 * the winner's team, subscription and paid order intact. That is why the check
 * below is a fast path and not the safety mechanism.
 */
const provisionTeam = async (
  payload: Payload,
  order: Order,
  req: PayloadRequest,
): Promise<void> => {
  const ownerId = relId(order.requestedBy)
  const name = order.teamName?.trim()

  // Both are set by `POST /orders/request`; an order missing either was written
  // by hand in the admin. Refusing loudly is right — the alternative is a paid
  // order that silently bought nothing.
  if (!ownerId || !name) {
    throw new Error(
      `Order ${order.orderNumber} is a team purchase but is missing ${
        !ownerId ? 'a requesting user' : 'a team name'
      }. Fill it in, then re-mark this order paid.`,
    )
  }

  const found = await payload.find({
    collection: 'teams',
    where: { originOrder: { equals: order.id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const team =
    found.docs[0] ??
    (await payload.create({
      collection: 'teams',
      data: {
        name,
        isPersonal: false,
        owner: ownerId,
        originOrder: order.id,
        // The Teams `beforeChange` would add the owner anyway; stating it here
        // keeps this readable as "a team of one, owned by the buyer".
        members: [{ member: ownerId, role: ['owner'] }],
      },
      overrideAccess: true,
      req,
    }))

  await provisionSubscription(payload, order, team.id, req)
}

/**
 * Issues the license a marketplace order paid for — a template or a block.
 *
 * One function for both kinds, because they are the same transaction: the only
 * difference is which column on the order names the item, and which column on the
 * licence records it. Idempotent through the unique `licenseKey`, so an item
 * already licensed to this team is left alone rather than duplicated — which is
 * what makes two operators clicking "mark paid" at the same instant safe.
 */
const provisionLicense = async (
  payload: Payload,
  order: Order,
  req: PayloadRequest,
): Promise<void> => {
  const teamId = relId(order.team)
  const item = licensedItem(order)
  if (!teamId || !item) return

  const existing = await payload.find({
    collection: 'licenses',
    where: { licenseKey: { equals: licenseKey(teamId, item.kind, item.id, 'active') } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  if (existing.docs.length) return

  await payload.create({
    collection: 'licenses',
    data: {
      team: teamId,
      ...(item.kind === 'template'
        ? { template: item.id }
        : item.kind === 'block'
          ? { block: item.id }
          : { blockPack: item.id }),
      kind: 'purchase',
      status: 'active',
      order: order.id,
    },
    overrideAccess: true,
    req,
  })
}

/**
 * Closes an open seat-grace window.
 *
 * The team is paid again, so the countdown banner and the borrowed allowance both
 * have to go — otherwise `/billing` keeps warning about a deadline that no longer
 * applies. Cleared here rather than on read because this is the moment the fact
 * changes, and the read path runs on every public page view.
 */
const clearSeatGrace = async (
  payload: Payload,
  teamId: number,
  req: PayloadRequest,
): Promise<void> => {
  try {
    const team = await payload.findByID({
      collection: 'teams',
      id: teamId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (!team?.seatGraceUntil && !team?.seatGraceSeats) return

    await payload.update({
      collection: 'teams',
      id: teamId,
      data: { seatGraceUntil: null, seatGraceSeats: null },
      overrideAccess: true,
      req,
    })
  } catch (err) {
    // Cosmetic: `effectiveSeats` takes the max, so a stale window can only ever be
    // too generous, and it expires on its own.
    payload.logger.warn({ err, teamId }, 'Could not clear the seat grace window')
  }
}

/**
 * Adds the seats a paid `seat_addon` order bought.
 *
 * Additive on top of whatever the team already has: `subscriptions.seats` is an
 * absolute override of the plan's count, so the base has to be resolved first
 * (the override if one exists, otherwise the plan's own number) and the purchase
 * added to it. Writing `quantity` alone would silently *reduce* a team that had
 * already bought seats.
 *
 * If there is no live subscription by the time an operator marks this paid — the
 * team let the plan lapse between ordering and paying — there is nowhere to put
 * the seats. That is logged rather than swallowed: the customer has paid, so it
 * needs a person, not a silent no-op.
 */
const provisionSeats = async (
  payload: Payload,
  order: Order,
  req: PayloadRequest,
): Promise<void> => {
  const teamId = relId(order.team)
  const quantity = order.quantity ?? 0
  if (!teamId || quantity < 1) return

  const existing = await findLiveSubscription(payload, teamId, req, { depth: 1 })
  if (!existing) {
    throw new Error(
      `Order ${order.orderNumber} bought ${quantity} seats but team ${teamId} has no live ` +
        `subscription to add them to. Restore the subscription, then re-mark this order paid.`,
    )
  }

  const plan = existing.plan
  const planSeats =
    plan && typeof plan === 'object' ? planEntitlements(plan.features).seats : 1

  await payload.update({
    collection: 'subscriptions',
    id: existing.id,
    data: { seats: (existing.seats ?? planSeats) + quantity },
    overrideAccess: true,
    req,
  })
}

/**
 * **The single provisioning path.** Nothing else in the codebase creates a
 * subscription, a license or a shared team in response to money.
 *
 * Fires only on the `→ paid` edge, so an operator editing a paid order's note
 * does not re-grant anything, and a re-save is a no-op. Both branches are
 * additionally idempotent on their own (unique `activeKey` / `licenseKey`),
 * because two admins can click "mark paid" at the same moment.
 */
export const provisionOnPaid: CollectionAfterChangeHook<Order> = async ({
  doc,
  previousDoc,
  req,
}) => {
  if (doc.status !== 'paid') return doc
  if (previousDoc?.status === 'paid') return doc

  try {
    if (doc.type === 'subscription') {
      await provisionSubscription(req.payload, doc, relId(doc.team), req)
    } else if (doc.type === 'team_create') {
      await provisionTeam(req.payload, doc, req)
    } else if (isPurchaseType(doc.type)) {
      await provisionLicense(req.payload, doc, req)
    } else if (doc.type === 'seat_addon') {
      await provisionSeats(req.payload, doc, req)
    }
  } catch (err) {
    // Never swallow this silently: the customer has paid and the operator
    // believes the order is settled, so a failed grant is a support incident.
    req.payload.logger.error(
      { err, orderId: doc.id },
      'Failed to provision entitlements for a paid order',
    )
    throw err
  }

  return doc
}
