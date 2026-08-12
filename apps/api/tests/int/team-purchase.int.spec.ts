import type { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Order, Plan, Team, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { OrderRequestHandler } from '@/collections/Orders/endpoints/order-request'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

/**
 * A shared team is something you buy, not something you make.
 *
 * The rule has two halves and both are load-bearing: `POST /teams` is closed to
 * customers, and `POST /orders/request` is the only door — so the assertions
 * below check the door *and* the wall. Testing only the endpoint would pass
 * happily against a build where anyone can still POST a team, which is the exact
 * hole this change closes.
 *
 * The other thing worth asserting is the negative: a personal space must still be
 * provisioned automatically. Closing team creation with a rule that also caught
 * `ensurePersonalTeam` would lock every new signup out of their own workspace.
 */
describe('Buying a team', () => {
  let buyer: User
  let outsider: User
  let admin: User
  let teamPlan: Plan
  let soloPlan: Plan
  let personalTeamId: number
  let placedOrder: Order
  const createdTeams: number[] = []
  const createdOrders: number[] = []
  const createdSubscriptions: number[] = []

  const request = async (body: unknown, user?: User) => {
    const req = { payload, user, json: async () => body } as unknown as PayloadRequest
    const res = await OrderRequestHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  /** The team a `team_create` order produced, if it has been provisioned. */
  const teamFromOrder = async (orderId: number): Promise<Team | null> => {
    const found = await payload.find({
      collection: 'teams',
      where: { originOrder: { equals: orderId } },
      limit: 2,
      depth: 0,
      overrideAccess: true,
    })
    expect(found.totalDocs).toBeLessThanOrEqual(1)
    return (found.docs[0] as Team) ?? null
  }

  beforeAll(async () => {
    payload = await initPayload()
    buyer = await createTestUser(payload, { prefix: 'buy-team' })
    outsider = await createTestUser(payload, { prefix: 'buy-none' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'buy-admin' })

    teamPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `team-plan-${uid()}`,
        name: 'Team Plan',
        kind: 'team',
        interval: 'monthly',
        priceCents: 14_900_000,
        isPublic: false,
        features: { seats: 3, maxInvitations: null, maxTemplates: null, storageMb: null },
      },
    })

    soloPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `solo-plan-${uid()}`,
        name: 'Solo Plan',
        interval: 'monthly',
        priceCents: 4_900_000,
        isPublic: false,
        features: { seats: 1 },
      },
    })
  })

  describe('the wall', () => {
    it('refuses a team created directly by a customer', async () => {
      await expect(
        payload.create({
          collection: 'teams',
          data: { name: `Free Team ${uid()}`, owner: buyer.id },
          user: buyer,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      const leaked = await payload.find({
        collection: 'teams',
        where: { owner: { equals: buyer.id } },
        depth: 0,
        overrideAccess: true,
      })
      // Only the personal space, and only if something has provisioned it yet.
      expect(leaked.docs.every((team) => team.isPersonal)).toBe(true)
    })

    it('still provisions a personal space automatically', async () => {
      const personal = await ensurePersonalTeam(payload, buyer.id)
      expect(personal.isPersonal).toBe(true)
      personalTeamId = personal.id
    })

    it('lets an operator create one directly', async () => {
      const team = (await payload.create({
        collection: 'teams',
        data: { name: `Ops Team ${uid()}`, owner: admin.id },
        user: admin,
        overrideAccess: false,
      })) as Team
      createdTeams.push(team.id)
      expect(team.isPersonal).toBeFalsy()
    })
  })

  describe('the door', () => {
    it('needs a name', async () => {
      const res = await request({ type: 'team_create', planId: teamPlan.id }, buyer)
      expect(res.status).toBe(400)
    })

    it('needs a plan', async () => {
      const res = await request({ type: 'team_create', teamName: 'Nameless' }, buyer)
      expect(res.status).toBe(400)
    })

    it('refuses an individual plan', async () => {
      // `soloPlan` leaves `kind` unset, which reads as `individual` — the case an
      // operator creates by not thinking about it, and the one that would
      // otherwise buy a shared space with room for nobody but the owner.
      const res = await request(
        { type: 'team_create', teamName: 'Party of one', planId: soloPlan.id },
        buyer,
      )
      expect(res.status).toBe(400)
      expect(res.body.errors[0].message).toContain('individual plan')
    })

    it('refuses an anonymous request', async () => {
      const res = await request({
        type: 'team_create',
        teamName: 'Anon',
        planId: teamPlan.id,
      })
      expect(res.status).toBe(403)
    })

    it('records an order without creating anything', async () => {
      const res = await request(
        { type: 'team_create', teamName: 'Acme Events', planId: teamPlan.id },
        buyer,
      )
      expect(res.status).toBe(201)
      expect(res.body.teamName).toBe('Acme Events')
      expect(res.body.status).toBe('pending')
      expect(res.body.amountCents).toBe(teamPlan.priceCents)
      createdOrders.push(res.body.id)

      placedOrder = (await payload.findByID({
        collection: 'orders',
        id: res.body.id,
        depth: 0,
        overrideAccess: true,
      })) as Order

      // Billed to the payer's personal space — the team being bought has no id.
      expect(placedOrder.team).toBe(personalTeamId)
      expect(await teamFromOrder(placedOrder.id)).toBeNull()
    })

    it('holds the space open for one order at a time', async () => {
      const res = await request(
        { type: 'team_create', teamName: 'Second Team', planId: teamPlan.id },
        buyer,
      )
      expect(res.status).toBe(409)
      expect(res.body.errors[0].code).toBe('order_already_open')
    })
  })

  describe('provisioning', () => {
    it('creates the team and its subscription when the order is paid', async () => {
      await payload.update({
        collection: 'orders',
        id: placedOrder.id,
        data: { status: 'paid' },
        overrideAccess: true,
      })

      const team = await teamFromOrder(placedOrder.id)
      expect(team).not.toBeNull()
      createdTeams.push(team!.id)

      expect(team!.name).toBe('Acme Events')
      expect(team!.isPersonal).toBeFalsy()
      expect(team!.owner).toBe(buyer.id)
      // A shared team gets a join code; the buyer is its sole member for now.
      expect(team!.joinCode).toBeTruthy()
      expect(team!.members?.length).toBe(1)

      const entitlements = await resolveTeamEntitlements(payload, team!.id)
      expect(entitlements.source).toBe('subscription')
      expect(entitlements.planId).toBe(teamPlan.id)
      expect(entitlements.seats).toBe(3)

      const subscriptions = await payload.find({
        collection: 'subscriptions',
        where: { team: { equals: team!.id } },
        depth: 0,
        overrideAccess: true,
      })
      expect(subscriptions.totalDocs).toBe(1)
      createdSubscriptions.push(subscriptions.docs[0]!.id)

      // The payer's own space is untouched — it paid, it did not upgrade.
      const payerEntitlements = await resolveTeamEntitlements(payload, personalTeamId)
      expect(payerEntitlements.planId).not.toBe(teamPlan.id)
    })

    it('does not create a second team when the order is saved again', async () => {
      await payload.update({
        collection: 'orders',
        id: placedOrder.id,
        data: { note: 'Reconciled against bank ref 12345' },
        overrideAccess: true,
      })

      // `teamFromOrder` asserts at most one row — the unique `originOrder` index
      // is what guarantees it, not the order of these two writes.
      const team = await teamFromOrder(placedOrder.id)
      expect(team).not.toBeNull()
    })

    it('leaves the new team invisible to everyone but its owner', async () => {
      const team = await teamFromOrder(placedOrder.id)
      const visible = await payload.find({
        collection: 'teams',
        where: { id: { equals: team!.id } },
        user: outsider,
        overrideAccess: false,
      })
      expect(visible.totalDocs).toBe(0)
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'teams', createdTeams)
    await deleteDocs(payload, 'orders', createdOrders)
    await deleteDocs(payload, 'plans', [teamPlan?.id, soloPlan?.id])
    await deleteUsers(payload, [buyer?.id, outsider?.id, admin?.id])
  })
})
