import type { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Order, Plan, Team, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { OrderRequestHandler } from '@/collections/Orders/endpoints/order-request'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { splitRevenue } from '@/collections/Orders/statuses'
import { OrderCancelHandler } from '@/collections/Orders/endpoints/order-cancel'
import { ORDER_ALREADY_OPEN } from '@/collections/Orders/open-order'

let payload: Payload

describe('Orders and manual provisioning', () => {
  let customer: User
  let outsider: User
  let admin: User
  let team: Team
  let plan: Plan
  const orderIds: number[] = []
  const subscriptionIds: number[] = []

  const request = async (body: unknown, user?: User) => {
    const req = {
      payload,
      user,
      json: async () => body,
    } as unknown as PayloadRequest
    const res = await OrderRequestHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, unknown> }
  }

  const cancel = async (id: number | string, user?: User) => {
    const req = { payload, user, routeParams: { id: String(id) } } as unknown as PayloadRequest
    const res = await OrderCancelHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, unknown> }
  }

  beforeAll(async () => {
    payload = await initPayload()
    customer = await createTestUser(payload, { prefix: 'ord-cust' })
    outsider = await createTestUser(payload, { prefix: 'ord-out' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'ord-admin' })
    team = await ensurePersonalTeam(payload, customer.id)
    plan = await payload.create({
      collection: 'plans',
      data: {
        slug: `ord-plan-${uid()}`,
        name: 'Order Plan',
        interval: 'monthly',
        priceCents: 14_900_000,
        currency: 'IDR',
        features: { maxInvitations: 50, seats: 3, removeWatermark: true },
      },
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'subscriptions', subscriptionIds)
    await deleteDocs(payload, 'orders', orderIds)
    await deleteDocs(payload, 'plans', [plan?.id])
    await deleteUsers(payload, [customer?.id, outsider?.id, admin?.id])
  })

  it('rejects an anonymous request', async () => {
    const { status } = await request({ type: 'subscription', planId: plan.id })
    expect(status).toEqual(403)
  })

  it('computes the amount server-side and ignores anything the client sends', async () => {
    const { status, body } = await request(
      // A hostile client naming its own price. The schema strips unknown keys,
      // and the handler reads `plan.priceCents` regardless — this asserts the
      // combination, because zod v4 stripping is silent.
      { type: 'subscription', planId: plan.id, amountCents: 1, priceCents: 1 },
      customer,
    )

    expect(status).toEqual(201)
    expect(body.amountCents).toEqual(14_900_000)
    expect(body.status).toEqual('pending')
    expect(String(body.orderNumber)).toMatch(/^UDG-\d{8}-[0-9A-F]{6}$/)
    orderIds.push(body.id as number)
  })

  it('refuses a second order while one is still open, and says which', async () => {
    const { status, body } = await request(
      { type: 'subscription', planId: plan.id },
      customer,
    )

    expect(status).toEqual(409)

    // The detail must live inside `errors[0]`: `@payloadcms/sdk` throws away every
    // other top-level key of an error body, so a payload placed beside `errors`
    // would reach the browser as nothing. This asserts the contract the upgrade
    // flow's conflict handler depends on.
    const detail = (body.errors as Record<string, unknown>[])[0]!
    expect(detail.code).toEqual(ORDER_ALREADY_OPEN)
    expect(detail.isSameRequest).toBe(true)
    expect((detail.order as { id: number }).id).toEqual(orderIds[0])
  })

  it('refuses a second order for a *different* plan too', async () => {
    const other = await payload.create({
      collection: 'plans',
      data: { slug: `ord-other-${uid()}`, name: 'Other Plan', priceCents: 100 },
    })

    const { status, body } = await request(
      { type: 'subscription', planId: other.id },
      customer,
    )

    // One order per team, not one per plan: two open orders would mean two order
    // numbers against one bank transfer.
    expect(status).toEqual(409)
    const detail = (body.errors as Record<string, unknown>[])[0]!
    expect(detail.isSameRequest).toBe(false)

    await deleteDocs(payload, 'plans', [other.id])
  })

  it('still 404s an unknown plan rather than masking it with the conflict', async () => {
    const { status } = await request({ type: 'subscription', planId: 99_999_999 }, customer)
    expect(status).toEqual(404)
  })

  it('refuses to bill a team the caller does not belong to', async () => {
    const { status } = await request(
      { type: 'subscription', planId: plan.id, teamId: team.id },
      outsider,
    )
    expect(status).toEqual(403)
  })

  it('400s a request with no plan', async () => {
    const { status } = await request({ type: 'subscription' }, customer)
    expect(status).toEqual(400)
  })

  it('will not sell an inactive plan', async () => {
    await payload.update({ collection: 'plans', id: plan.id, data: { isActive: false } })
    const { status } = await request({ type: 'subscription', planId: plan.id }, outsider)
    expect(status).toEqual(400)
    await payload.update({ collection: 'plans', id: plan.id, data: { isActive: true } })
  })

  it('keeps customers out of the orders collection entirely', async () => {
    await expect(
      payload.create({
        collection: 'orders',
        overrideAccess: false,
        user: customer,
        // Cast: Payload's overloaded `create` signature wants a fully-formed
        // document, but the point of this case is that access control rejects the
        // call before validation ever runs.
        data: { type: 'subscription', team: team.id, plan: plan.id, amountCents: 0 } as never,
      }),
    ).rejects.toThrow()
  })

  it("lets the buyer read their team's own orders", async () => {
    const found = await payload.find({
      collection: 'orders',
      overrideAccess: false,
      user: customer,
      where: { id: { equals: orderIds[0] } },
    })
    expect(found.totalDocs).toEqual(1)

    const hidden = await payload.find({
      collection: 'orders',
      overrideAccess: false,
      user: outsider,
      where: { id: { equals: orderIds[0] } },
    })
    expect(hidden.totalDocs).toEqual(0)
  })

  it('lets the requester withdraw their own open order, and then reorder', async () => {
    const first = orderIds[0]!
    const { status } = await cancel(first, customer)
    expect(status).toEqual(200)

    const stored = await payload.findByID({ collection: 'orders', id: first })
    expect(stored.status).toEqual('canceled')

    // Withdrawing clears the way — this is the "cancel it, or wait" promise.
    const reordered = await request({ type: 'subscription', planId: plan.id }, customer)
    expect(reordered.status).toEqual(201)
    orderIds.push(reordered.body.id as number)
  })

  it('will not let an outsider cancel, and does not confirm the order exists', async () => {
    const { status } = await cancel(orderIds[orderIds.length - 1]!, outsider)
    expect(status).toEqual(404)
  })

  it('rejects an anonymous cancel', async () => {
    const { status } = await cancel(orderIds[orderIds.length - 1]!)
    expect(status).toEqual(403)
  })

  it('provisions exactly one subscription when an order is marked paid', async () => {
    const paid = (await payload.update({
      collection: 'orders',
      id: orderIds[orderIds.length - 1]!,
      data: { status: 'paid', paymentRef: 'TRF/TEST/1' },
      user: admin,
    })) as Order

    expect(paid.paidAt).toBeTruthy()

    const subscriptions = await payload.find({
      collection: 'subscriptions',
      where: { team: { equals: team.id } },
    })
    expect(subscriptions.totalDocs).toEqual(1)
    subscriptionIds.push(...subscriptions.docs.map((d) => d.id))

    const subscription = subscriptions.docs[0]!
    expect(subscription.status).toEqual('active')
    // A monthly plan buys a month — the term has to be set, or a paid customer
    // would silently be perpetual.
    expect(subscription.currentPeriodEnd).toBeTruthy()

    const entitlements = await resolveTeamEntitlements(payload, team.id)
    expect(entitlements.source).toEqual('subscription')
    expect(entitlements.removeWatermark).toBe(true)
  })

  it('does not re-provision when a paid order is edited again', async () => {
    await payload.update({
      collection: 'orders',
      id: orderIds[orderIds.length - 1]!,
      data: { note: 'reconciled against the July statement' },
      user: admin,
    })

    const subscriptions = await payload.find({
      collection: 'subscriptions',
      where: { team: { equals: team.id } },
    })
    expect(subscriptions.totalDocs).toEqual(1)
  })

  it('extends the existing term when the same plan is paid for again', async () => {
    const before = await payload.find({
      collection: 'subscriptions',
      where: { team: { equals: team.id } },
    })
    const firstEnd = new Date(before.docs[0]!.currentPeriodEnd!).getTime()

    const renewal = await request({ type: 'subscription', planId: plan.id }, customer)
    orderIds.push(renewal.body.id as number)

    await payload.update({
      collection: 'orders',
      id: renewal.body.id as number,
      data: { status: 'paid' },
      user: admin,
    })

    const after = await payload.find({
      collection: 'subscriptions',
      where: { team: { equals: team.id } },
    })
    // Still one row — `activeKey` is unique, so a renewal must extend rather
    // than insert — and the term moved forward rather than restarting from now.
    expect(after.totalDocs).toEqual(1)
    expect(new Date(after.docs[0]!.currentPeriodEnd!).getTime()).toBeGreaterThan(firstEnd)
  })

  it('refuses to self-cancel a paid order — that is a refund, not a withdrawal', async () => {
    const paidOrder = await payload.find({
      collection: 'orders',
      where: { and: [{ team: { equals: team.id } }, { status: { equals: 'paid' } }] },
      limit: 1,
    })
    const { status, body } = await cancel(paidOrder.docs[0]!.id, customer)
    expect(status).toEqual(400)
    expect(JSON.stringify(body)).toMatch(/already been paid/)
  })

  it('splits revenue so the parts always sum to the gross', () => {
    for (const amount of [0, 1, 99, 4_900_000, 14_900_001]) {
      const { platformFeeCents, sellerNetCents } = splitRevenue(amount)
      expect(platformFeeCents + sellerNetCents).toEqual(amount)
      expect(sellerNetCents).toBeGreaterThanOrEqual(0)
    }
  })
})
