import type { Payload } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Plan, Team, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { FREE_FALLBACK } from '@/collections/Plans/features'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

/**
 * The resolution chain is the load-bearing part of billing: every quota, the
 * watermark and the marketplace gate read it, so getting the order wrong would
 * silently hand out (or withhold) paid features everywhere at once.
 */
describe('Entitlement resolution', () => {
  let user: User
  let team: Team
  let paidPlan: Plan
  const subscriptionIds: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    user = await createTestUser(payload, { prefix: 'ent-user' })
    team = await ensurePersonalTeam(payload, user.id)
    paidPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `ent-paid-${uid()}`,
        name: 'Entitlement Paid',
        interval: 'monthly',
        priceCents: 100_000,
        features: {
          maxInvitations: 42,
          maxTemplates: null,
          storageMb: 2048,
          seats: 4,
          removeWatermark: true,
          marketplaceAccess: true,
          canSellTemplates: true,
        },
      },
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'subscriptions', subscriptionIds)
    await deleteDocs(payload, 'plans', [paidPlan?.id])
    await deleteUsers(payload, [user?.id])
  })

  it('falls back to the plan flagged `isDefault` when a team has no subscription', async () => {
    const entitlements = await resolveTeamEntitlements(payload, team.id)
    expect(entitlements.source).toEqual('default')

    // Deliberately does NOT assert *which* plan: `isDefault` is a global
    // singleton, the suite runs one Payload per vitest worker against the shared
    // dev database, and `plans.int.spec.ts` necessarily moves the flag while
    // testing that it is a singleton. Re-querying the default here to compare
    // against left a race window that failed roughly one run in ten. `source`
    // is the property this spec is actually about — that a team with no
    // subscription resolves through the *default plan* branch rather than the
    // hardcoded floor. Which tier holds the flag is `plans.int.spec.ts`'s job.
    expect(entitlements.planSlug).toBeTruthy()
    expect(entitlements.planId).not.toBeNull()
  })

  it('returns the hardcoded floor for a team that does not exist', async () => {
    const entitlements = await resolveTeamEntitlements(payload, null)

    expect(entitlements.source).toEqual('fallback')
    expect(entitlements.maxInvitations).toEqual(FREE_FALLBACK.maxInvitations)
  })

  it('prefers a live subscription over the default plan', async () => {
    const subscription = await payload.create({
      collection: 'subscriptions',
      data: {
        team: team.id,
        plan: paidPlan.id,
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 86_400_000).toISOString(),
      },
    })
    subscriptionIds.push(subscription.id)

    const entitlements = await resolveTeamEntitlements(payload, team.id)

    expect(entitlements.source).toEqual('subscription')
    expect(entitlements.planId).toEqual(paidPlan.id)
    expect(entitlements.maxInvitations).toEqual(42)
    // `null` on a numeric limit means unlimited, not zero.
    expect(entitlements.maxTemplates).toBeNull()
    expect(entitlements.removeWatermark).toBe(true)
  })

  it("lets a per-team seat override beat the plan's own count", async () => {
    const [subscription] = subscriptionIds.slice(-1)
    await payload.update({
      collection: 'subscriptions',
      id: subscription!,
      data: { seats: 9 },
    })

    const entitlements = await resolveTeamEntitlements(payload, team.id)
    expect(entitlements.seats).toEqual(9)
  })

  it('treats a lapsed period as expired without any scheduler, and marks the row', async () => {
    const [subscription] = subscriptionIds.slice(-1)
    await payload.update({
      collection: 'subscriptions',
      id: subscription!,
      // Backdated: this is exactly the state a cron would have swept, and the
      // point of resolving expiry on read is that there is no cron.
      data: { currentPeriodEnd: new Date(Date.now() - 86_400_000).toISOString() },
    })

    const entitlements = await resolveTeamEntitlements(payload, team.id)
    expect(entitlements.source).toEqual('default')

    const stored = await payload.findByID({
      collection: 'subscriptions',
      id: subscription!,
    })
    expect(stored.status).toEqual('expired')
    // Expiring the row must clear `activeKey`, or the team can never be sold
    // another subscription (the unique index would reject the insert).
    expect(stored.activeKey ?? null).toBeNull()
  })

  it('ignores a canceled subscription', async () => {
    const subscription = await payload.create({
      collection: 'subscriptions',
      data: { team: team.id, plan: paidPlan.id, status: 'canceled' },
    })
    subscriptionIds.push(subscription.id)

    const entitlements = await resolveTeamEntitlements(payload, team.id)
    expect(entitlements.source).toEqual('default')
  })

  it('refuses a second live subscription for one team, at the database level', async () => {
    const first = await payload.create({
      collection: 'subscriptions',
      data: { team: team.id, plan: paidPlan.id, status: 'active' },
    })
    subscriptionIds.push(first.id)

    await expect(
      payload.create({
        collection: 'subscriptions',
        data: { team: team.id, plan: paidPlan.id, status: 'active' },
      }),
    ).rejects.toThrow()
  })

  it('only admins may write a subscription', async () => {
    await expect(
      payload.create({
        collection: 'subscriptions',
        overrideAccess: false,
        user,
        data: { team: team.id, plan: paidPlan.id, status: 'active' },
      }),
    ).rejects.toThrow()
  })

  it("lets a member read their own team's subscription", async () => {
    const found = await payload.find({
      collection: 'subscriptions',
      overrideAccess: false,
      user,
      where: { team: { equals: team.id } },
    })
    expect(found.totalDocs).toBeGreaterThan(0)
  })
})
