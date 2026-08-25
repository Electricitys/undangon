import type { Payload } from 'payload'

import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Plan, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { PlansPublicHandler, toPublicPlan } from '@/collections/Plans/endpoints/plans-public'
import { FREE_FALLBACK } from '@/collections/Plans/features'
import { seedPlans } from '@/seeds/plans'

let payload: Payload

describe('Plans Service', () => {
  let plan: Plan
  let hiddenPlan: Plan
  let customer: User
  let admin: User

  beforeAll(async () => {
    payload = await initPayload()
    customer = await createTestUser(payload, { prefix: 'plan-user' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'plan-admin' })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'plans', [plan?.id, hiddenPlan?.id])
    await deleteUsers(payload, [customer?.id, admin?.id])
  })

  it('seeds the free tier with the launch offer, over an unchanged floor', async () => {
    // The v1 launch offer: the seeded Free tier grants `marketplaceAccess`, the
    // ONE deliberate divergence from FREE_FALLBACK (which only applies against
    // an empty plans table, and stays conservative). Asserted against the seed
    // *definition*, not the live row — `ensureSeedPlan` never rewrites an
    // existing row, so a pre-launch database legitimately differs until an
    // operator edits it. If the offer is ever ended by changing the seed, this
    // test is the reminder to shrink the marketing copy with it.
    const free = seedPlans().find((p) => p.slug === 'free')!

    expect(free.isDefault).toBe(true)
    expect(free.features).toEqual({ ...FREE_FALLBACK, marketplaceAccess: true })
    expect(FREE_FALLBACK.marketplaceAccess).toBe(false)
  })

  it('creates a plan with typed features', async () => {
    plan = await payload.create({
      collection: 'plans',
      data: {
        slug: `test-plan-${uid()}`,
        name: 'Test Plan',
        priceCents: 1000,
        features: { maxInvitations: 5, storageMb: 100, seats: 2, removeWatermark: true },
        marketingFeatures: [{ label: 'Five invitations' }],
      },
    })

    expect(plan.features?.maxInvitations).toEqual(5)
    expect(plan.features?.removeWatermark).toBe(true)
    // Unset numerics stay null — `planEntitlements` reads that as "unlimited".
    expect(plan.features?.maxTemplates ?? null).toBeNull()
  })

  it('reads a plan back by id and by query', async () => {
    const byId = await payload.findByID({ collection: 'plans', id: plan.id })
    expect(byId.slug).toEqual(plan.slug)

    const found = await payload.find({
      collection: 'plans',
      where: { id: { equals: plan.id } },
    })
    expect(found.totalDocs).toEqual(1)
  })

  it('lets a signed-in user read active public plans but not write them', async () => {
    const visible = await payload.find({
      collection: 'plans',
      overrideAccess: false,
      user: customer,
      where: { id: { equals: plan.id } },
    })
    expect(visible.totalDocs).toEqual(1)

    await expect(
      payload.create({
        collection: 'plans',
        overrideAccess: false,
        user: customer,
        data: { slug: `sneaky-${uid()}`, name: 'Sneaky', features: { maxInvitations: 9999 } },
      }),
    ).rejects.toThrow()
  })

  it('hides inactive and non-public plans from non-admins', async () => {
    hiddenPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `hidden-plan-${uid()}`,
        name: 'Hidden Plan',
        isPublic: false,
        isActive: false,
      },
    })

    const asCustomer = await payload.find({
      collection: 'plans',
      overrideAccess: false,
      user: customer,
      where: { id: { equals: hiddenPlan.id } },
    })
    expect(asCustomer.totalDocs).toEqual(0)

    const asAdmin = await payload.find({
      collection: 'plans',
      overrideAccess: false,
      user: admin,
      where: { id: { equals: hiddenPlan.id } },
    })
    expect(asAdmin.totalDocs).toEqual(1)
  })

  it('whitelists the public projection', () => {
    const projected = toPublicPlan(plan)
    // Everything an operator might add later (payout terms, internal notes) must
    // stay out unless it is added to `toPublicPlan` deliberately.
    expect(Object.keys(projected).sort()).toEqual(
      [
        'audience',
        'badge',
        'currency',
        'description',
        'features',
        'id',
        'interval',
        'isDefault',
        'kind',
        'marketingFeatures',
        'name',
        'priceCents',
        'slug',
        'tagline',
      ].sort(),
    )
    expect(projected.marketingFeatures).toEqual(['Five invitations'])
  })

  it('serves only active, public plans anonymously', async () => {
    const req = { payload, user: null } as never
    const res = await PlansPublicHandler(req)
    const body = (await res.json()) as { docs: { id: number }[] }
    const ids = body.docs.map((d) => d.id)

    expect(ids).toContain(plan.id)
    expect(ids).not.toContain(hiddenPlan.id)
  })

  it('keeps `isDefault` a singleton', async () => {
    const seeded = await payload.find({
      collection: 'plans',
      where: { isDefault: { equals: true } },
      limit: 10,
    })
    // The seed marks `free` as the default; promoting another plan must demote it.
    const previous = seeded.docs[0]

    // Promoted plan is a throwaway with the *free tier's* entitlements, not the
    // feature-rich fixture above. `isDefault` is global and other specs run
    // concurrently against this database, so for the moment this test holds the
    // flag, every other team resolves through this row — granting them
    // `removeWatermark` for a few milliseconds broke the watermark spec.
    const stand_in = await payload.create({
      collection: 'plans',
      data: {
        slug: `default-probe-${uid()}`,
        name: 'Default Probe',
        features: { ...FREE_FALLBACK },
        isDefault: true,
      },
    })

    const defaults = await payload.find({
      collection: 'plans',
      where: { isDefault: { equals: true } },
      limit: 10,
    })
    expect(defaults.totalDocs).toEqual(1)
    expect(defaults.docs[0]?.id).toEqual(stand_in.id)

    // Restore first, then remove the probe — the other order would leave the
    // suite with no default plan at all.
    if (previous) {
      await payload.update({
        collection: 'plans',
        id: previous.id,
        data: { isDefault: true },
      })
    }
    await deleteDocs(payload, 'plans', [stand_in.id])
  })

  it('deletes a plan', async () => {
    await payload.delete({ collection: 'plans', id: hiddenPlan.id })
    const found = await payload.find({
      collection: 'plans',
      where: { id: { equals: hiddenPlan.id } },
    })
    expect(found.totalDocs).toEqual(0)
    hiddenPlan = undefined as unknown as Plan
  })
})
