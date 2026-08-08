import type { CollectionAfterChangeHook, Payload, PayloadRequest } from 'payload'
import type { Order, Plan } from '@/payload-types'
import { relId } from '@/utils/rel-id'
import { INTERVAL_MONTHS, type PlanInterval } from '@/collections/Plans/features'
import { subscriptionActiveKey } from '@/collections/Subscriptions/statuses'
import { licenseKey } from '@/collections/Licenses'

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
 * Renewing or upgrading has to go through the live row rather than inserting a
 * second one, because `subscriptions.activeKey` is unique per team — an insert
 * would hit the index instead of extending the term. Same plan → extend; new
 * plan → replace in place, which also preserves the row's history rather than
 * leaving a canceled orphan for every upgrade.
 */
const provisionSubscription = async (
  payload: Payload,
  order: Order,
  req: PayloadRequest,
): Promise<void> => {
  const teamId = relId(order.team)
  const planId = relId(order.plan)
  if (!teamId || !planId) return

  const plan = (await payload.findByID({
    collection: 'plans',
    id: planId,
    depth: 0,
    overrideAccess: true,
    req,
  })) as Plan

  const live = await payload.find({
    collection: 'subscriptions',
    where: { activeKey: { equals: subscriptionActiveKey(teamId, 'active') } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const existing = live.docs[0]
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
  }

  if (existing) {
    await payload.update({
      collection: 'subscriptions',
      id: existing.id,
      data,
      overrideAccess: true,
      req,
    })
    return
  }

  await payload.create({ collection: 'subscriptions', data, overrideAccess: true, req })
}

/**
 * Issues the template license a marketplace order paid for. Idempotent through
 * the unique `licenseKey`: a template already licensed to this team is left
 * alone rather than duplicated.
 */
const provisionLicense = async (
  payload: Payload,
  order: Order,
  req: PayloadRequest,
): Promise<void> => {
  const teamId = relId(order.team)
  const templateId = relId(order.template)
  if (!teamId || !templateId) return

  const existing = await payload.find({
    collection: 'licenses',
    where: { licenseKey: { equals: licenseKey(teamId, templateId, 'active') } },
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
      template: templateId,
      kind: 'purchase',
      status: 'active',
      order: order.id,
    },
    overrideAccess: true,
    req,
  })
}

/**
 * **The single provisioning path.** Nothing else in the codebase creates a
 * subscription or a license in response to money.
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
      await provisionSubscription(req.payload, doc, req)
    } else if (doc.type === 'template_purchase') {
      await provisionLicense(req.payload, doc, req)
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
