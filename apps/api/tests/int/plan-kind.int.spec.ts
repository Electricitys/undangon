import type { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Plan, Team, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { OrderRequestHandler } from '@/collections/Orders/endpoints/order-request'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

/**
 * A plan belongs to one shape of space.
 *
 * A personal space is one member by construction, so a team plan bought there is
 * capacity that can never be filled; a shared team on an individual plan is a
 * space nobody else can be given. Four things enforce it — the schema, both plan
 * branches of `POST /orders/request`, the provisioner, and the `subscriptions`
 * guard — and this spec owns all four, because the interesting failures are the
 * ones where only three agree.
 *
 * The half that is *not* enforced matters just as much: entitlements are resolved
 * on read and never re-validated, so a subscription that predates the rule keeps
 * working. Half of the cases below are about that, and one of them exists because
 * getting it wrong takes a team's pages down rather than merely refusing a write.
 */
describe('Plan kind', () => {
  let buyer: User
  let admin: User
  let personalTeam: Team
  let sharedTeam: Team
  let individualPlan: Plan
  let teamPlan: Plan
  const createdPlans: number[] = []
  const createdOrders: number[] = []
  const createdSubscriptions: number[] = []
  const createdTeams: number[] = []

  const request = async (body: unknown, user?: User) => {
    const req = { payload, user, json: async () => body } as unknown as PayloadRequest
    const res = await OrderRequestHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const makePlan = async (data: Record<string, unknown>): Promise<Plan> => {
    const plan = (await payload.create({
      collection: 'plans',
      data: {
        slug: `kind-${uid()}`,
        name: 'Kind Fixture',
        priceCents: 1_000_000,
        isPublic: false,
        ...data,
      } as never,
      overrideAccess: true,
    })) as Plan
    createdPlans.push(plan.id)
    return plan
  }

  beforeAll(async () => {
    payload = await initPayload()
    buyer = await createTestUser(payload, { prefix: 'kind-buyer' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'kind-admin' })
    personalTeam = await ensurePersonalTeam(payload, buyer.id)

    sharedTeam = (await payload.create({
      collection: 'teams',
      data: {
        name: `Kind team ${uid()}`,
        owner: buyer.id,
        members: [{ member: buyer.id, role: ['owner'] }],
      },
      overrideAccess: true,
    })) as Team
    createdTeams.push(sharedTeam.id)

    individualPlan = await makePlan({ name: 'Solo Tier', features: { seats: 1 } })
    teamPlan = await makePlan({
      name: 'Shared Tier',
      kind: 'team',
      seatPriceCents: 500_000,
      features: { seats: 3 },
    })
  })

  describe('the schema', () => {
    /**
     * The field-level message, which is not the one on the Error.
     *
     * Payload reports a failed field `validate` as "The following field is
     * invalid: Kind" and carries the actionable text in `data.errors`. The admin
     * form shows the latter against the input; anything asserting on
     * `error.message` would pass without ever checking that an operator is told
     * what to do.
     */
    const fieldErrors = async (fn: () => Promise<unknown>): Promise<string> => {
      try {
        await fn()
      } catch (error) {
        const data = (error as { data?: { errors?: { message?: string }[] } }).data
        return (data?.errors ?? []).map((e) => e.message ?? '').join(' ')
      }
      throw new Error('Expected the write to be refused, but it succeeded.')
    }

    it('refuses a team plan that grants one seat', async () => {
      const message = await fieldErrors(() =>
        payload.create({
          collection: 'plans',
          data: {
            slug: `kind-bad-${uid()}`,
            name: 'Impossible',
            kind: 'team',
            features: { seats: 1 },
          } as never,
          overrideAccess: true,
        }),
      )
      expect(message).toMatch(/more than one seat/)
    })

    it('refuses lowering an existing team plan to one seat', async () => {
      // The drift case, and the reason an explicit label is safe at all: the
      // write never mentions `kind`, so the validator has to be reading the
      // stored value beside the incoming one.
      const message = await fieldErrors(() =>
        payload.update({
          collection: 'plans',
          id: teamPlan.id,
          data: { features: { seats: 1 } },
          overrideAccess: true,
        }),
      )
      expect(message).toMatch(/more than one seat/)
    })

    it('accepts a partial update that names only the kind', async () => {
      const updated = await payload.update({
        collection: 'plans',
        id: teamPlan.id,
        data: { kind: 'team' },
        overrideAccess: true,
      })
      expect(updated.kind).toEqual('team')
    })

    it('reads an unset kind as individual', async () => {
      expect(individualPlan.kind ?? 'individual').toEqual('individual')
    })
  })

  describe('POST /orders/request — subscription', () => {
    it('refuses a team plan on a personal space', async () => {
      const res = await request(
        { type: 'subscription', planId: teamPlan.id, teamId: personalTeam.id },
        buyer,
      )
      expect(res.status).toBe(400)
      expect(res.body.errors[0].message).toContain('team plan')
    })

    it('refuses an individual plan on a shared team', async () => {
      const res = await request(
        { type: 'subscription', planId: individualPlan.id, teamId: sharedTeam.id },
        buyer,
      )
      expect(res.status).toBe(400)
      expect(res.body.errors[0].message).toContain('individual plan')
    })

    it('accepts each plan on the space it is for', async () => {
      const onPersonal = await request(
        { type: 'subscription', planId: individualPlan.id, teamId: personalTeam.id },
        buyer,
      )
      expect(onPersonal.status).toBe(201)
      createdOrders.push(onPersonal.body.id)

      const onShared = await request(
        { type: 'subscription', planId: teamPlan.id, teamId: sharedTeam.id },
        buyer,
      )
      expect(onShared.status).toBe(201)
      createdOrders.push(onShared.body.id)
    })

    it('reports the mismatch rather than the open order it also has', async () => {
      // `personalTeam` now holds the open order placed above. A customer asking
      // for the wrong plan should be told *that* — being handed a 409 about an
      // unrelated order would send them to cancel something for no reason.
      const res = await request(
        { type: 'subscription', planId: teamPlan.id, teamId: personalTeam.id },
        buyer,
      )
      expect(res.status).toBe(400)
      expect(res.body.errors[0].message).toContain('team plan')
    })
  })

  describe('POST /orders/request — team_create', () => {
    it('refuses an individual plan even when it grants several seats', async () => {
      // The case the old `seats > 1` inference let straight through.
      const roomy = await makePlan({ name: 'Roomy Solo', features: { seats: 5 } })
      const res = await request(
        { type: 'team_create', teamName: 'Nope', planId: roomy.id },
        buyer,
      )
      expect(res.status).toBe(400)
      expect(res.body.errors[0].message).toContain('individual plan')
    })
  })

  describe('the admin paths around the endpoint', () => {
    it('refuses a mismatched grant written straight into subscriptions', async () => {
      await expect(
        payload.create({
          collection: 'subscriptions',
          data: { team: personalTeam.id, plan: teamPlan.id, status: 'active' },
          overrideAccess: true,
        }),
      ).rejects.toThrow(/team plan/)

      await expect(
        payload.create({
          collection: 'subscriptions',
          data: { team: sharedTeam.id, plan: individualPlan.id, status: 'active' },
          overrideAccess: true,
        }),
      ).rejects.toThrow(/individual plan/)
    })

    it('refuses to provision a hand-typed order, and leaves it pending', async () => {
      const order = await payload.create({
        collection: 'orders',
        data: {
          type: 'subscription',
          team: personalTeam.id,
          plan: teamPlan.id,
          status: 'pending',
          amountCents: 1_000_000,
          currency: 'IDR',
        } as never,
        overrideAccess: true,
      })
      createdOrders.push(order.id)

      await expect(
        payload.update({
          collection: 'orders',
          id: order.id,
          data: { status: 'paid' },
          overrideAccess: true,
        }),
      ).rejects.toThrow(/cannot be provisioned/)

      const after = await payload.findByID({
        collection: 'orders',
        id: order.id,
        depth: 0,
        overrideAccess: true,
      })
      expect(after.status).toEqual('pending')

      const subs = await payload.find({
        collection: 'subscriptions',
        where: { team: { equals: personalTeam.id } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      expect(subs.totalDocs).toEqual(0)
    })
  })

  describe('grandfathering', () => {
    let legacyId: number

    beforeAll(async () => {
      // A subscription that was legal when it was granted, then made mismatched
      // by an ordinary plan edit — which an operator is allowed to make.
      const sub = await payload.create({
        collection: 'subscriptions',
        data: { team: sharedTeam.id, plan: teamPlan.id, status: 'active' },
        overrideAccess: true,
      })
      legacyId = sub.id
      createdSubscriptions.push(sub.id)

      await payload.update({
        collection: 'plans',
        id: teamPlan.id,
        data: { kind: 'individual', features: { seats: 1 } },
        overrideAccess: true,
      })
    })

    it('keeps resolving the entitlements the team paid for', async () => {
      const resolved = await resolveTeamEntitlements(payload, sharedTeam.id)
      expect(resolved.source).toEqual('subscription')
      expect(resolved.planId).toEqual(teamPlan.id)
    })

    it('allows a write that does not move it, and refuses one that does', async () => {
      const touched = await payload.update({
        collection: 'subscriptions',
        id: legacyId,
        data: { note: 'operator touched this' },
        overrideAccess: true,
      })
      expect(touched.note).toEqual('operator touched this')

      const otherMismatch = await makePlan({ name: 'Another Solo', features: { seats: 1 } })
      await expect(
        payload.update({
          collection: 'subscriptions',
          id: legacyId,
          data: { plan: otherMismatch.id },
          overrideAccess: true,
        }),
      ).rejects.toThrow(/individual plan/)
    })

    it('lets a lapsed mismatched row expire on read instead of 400ing the team', async () => {
      // `resolveTeamEntitlements` *writes* during an ordinary read: a lapsed row
      // is updated to `expired`. If the guard judged that write, every page for
      // this team would fail with a 400 triggered by a GET — which is why it only
      // judges a write that changes the team or the plan.
      await payload.update({
        collection: 'subscriptions',
        id: legacyId,
        data: { currentPeriodEnd: new Date(Date.now() - 86_400_000).toISOString() },
        overrideAccess: true,
      })

      const resolved = await resolveTeamEntitlements(payload, sharedTeam.id)
      expect(resolved.source).not.toEqual('subscription')

      const after = await payload.findByID({
        collection: 'subscriptions',
        id: legacyId,
        depth: 0,
        overrideAccess: true,
      })
      expect(after.status).toEqual('expired')
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'orders', createdOrders)
    await deleteDocs(payload, 'teams', createdTeams)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteUsers(payload, [buyer?.id, admin?.id])
  })
})
