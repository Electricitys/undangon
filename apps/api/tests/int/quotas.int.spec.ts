import type { Payload } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Plan, Team, User } from '@/payload-types'
import {
  bulkyImageFile,
  createTestUser,
  deleteDocs,
  deleteUsers,
  imageFile,
  initPayload,
  uid,
} from './helpers'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

/**
 * Plan limits, at the boundary.
 *
 * Each case creates right up to the cap and asserts the next write is the one
 * that fails — an off-by-one here either gives away a free unit or blocks a
 * paying customer, and both are invisible without an explicit boundary test.
 */
describe('Plan quotas', () => {
  let user: User
  let team: Team
  let tinyPlan: Plan
  let subscriptionId: number | undefined
  const invitationIds: number[] = []
  const templateIds: number[] = []
  const mediaIds: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    user = await createTestUser(payload, { prefix: 'quota-user', roles: ['user', 'designer'] })
    team = await ensurePersonalTeam(payload, user.id)

    // Deliberately tiny, so the boundary is one or two rows away rather than
    // whatever the seeded free tier happens to be this month.
    tinyPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `quota-plan-${uid()}`,
        name: 'Quota Test',
        features: {
          maxInvitations: 1,
          maxTemplates: 1,
          // Small enough that the 1200x900 PNG fixture blows through it, but
          // non-zero so the first upload is genuinely allowed.
          storageMb: 1,
          seats: 1,
          removeWatermark: false,
        },
      },
    })

    const subscription = await payload.create({
      collection: 'subscriptions',
      data: { team: team.id, plan: tinyPlan.id, status: 'active' },
    })
    subscriptionId = subscription.id
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', mediaIds)
    await deleteDocs(payload, 'invitations', invitationIds)
    await deleteDocs(payload, 'templates', templateIds)
    await deleteDocs(payload, 'subscriptions', [subscriptionId])
    await deleteDocs(payload, 'plans', [tinyPlan?.id])
    await deleteUsers(payload, [user?.id])
  })

  it('allows invitations up to the cap and refuses the next one', async () => {
    const first = await payload.create({
      collection: 'invitations',
      data: { title: `Quota invite ${uid()}` },
      user,
    })
    invitationIds.push(first.id)

    await expect(
      payload.create({
        collection: 'invitations',
        data: { title: `Quota invite ${uid()}` },
        user,
      }),
    ).rejects.toThrow(/allows 1 invitations/)
  })

  it('allows templates up to the cap and refuses the next one', async () => {
    const first = await payload.create({
      collection: 'templates',
      data: { title: `Quota template ${uid()}` },
      user,
    })
    templateIds.push(first.id)

    await expect(
      payload.create({
        collection: 'templates',
        data: { title: `Quota template ${uid()}` },
        user,
      }),
    ).rejects.toThrow(/allows 1 templates/)
  })

  it('rejects with a 403 and a readable message, not an opaque 500', async () => {
    // Payload replaces the message of an unrecognized hook throw with a generic
    // `500 Something went wrong`. Hitting a plan limit is an ordinary outcome and
    // the user has to be told which limit — so the hooks throw `APIError`.
    // Without this case, the regression is invisible from the local API, which
    // surfaces the message either way.
    const err = await payload
      .create({
        collection: 'invitations',
        data: { title: `Quota status ${uid()}` },
        user,
      })
      .then(() => null)
      .catch((e: unknown) => e as { status?: number; message?: string })

    expect(err?.status).toEqual(403)
    expect(err?.message).toMatch(/Upgrade your plan/)
  })

  it('still allows updates once at the cap — a limit caps growth, not editing', async () => {
    const updated = await payload.update({
      collection: 'invitations',
      id: invitationIds[0]!,
      data: { description: 'edited while at the cap' },
      user,
    })
    expect(updated.description).toEqual('edited while at the cap')
  })

  it('refuses an upload that would exceed the storage quota', async () => {
    // A flat-colour PNG compresses to a few KB, so it fits inside the 1 MB
    // allowance and proves uploading still works at all.
    const first = await payload.create({
      collection: 'media',
      data: { alt: 'quota one' },
      file: await imageFile(),
      user,
    })
    mediaIds.push(first.id)

    // Noise does not compress: ~3 MB, so this is the write that must be refused.
    await expect(
      payload.create({
        collection: 'media',
        data: { alt: 'quota two' },
        file: await bulkyImageFile(),
        user,
      }),
    ).rejects.toThrow(/storage/i)
  })

  it('refuses a file *replacement* that would exceed the storage quota', async () => {
    // The gate has to hold on `update` as well as `create`. Payload lets an upload
    // collection swap its file on a PATCH — that is how `media-thumbnails` rows are
    // replaced in place — so a customer sitting just under their allowance could
    // otherwise PATCH a 3 MB file over a 5 KB one and land arbitrarily far past it.
    const small = await payload.create({
      collection: 'media',
      data: { alt: 'replace me' },
      file: await imageFile(),
      user,
    })
    mediaIds.push(small.id)

    await expect(
      payload.update({
        collection: 'media',
        id: small.id,
        data: { alt: 'replaced' },
        file: await bulkyImageFile(),
        user,
      }),
    ).rejects.toThrow(/storage/i)
  })

  it('allows a metadata-only update at the storage cap', async () => {
    // The counterpart the fix must not break: `alt` is not a file, and editing it
    // must stay possible for somebody already at their limit — the same positive
    // assertion the invitation-cap test above makes.
    const asset = await payload.create({
      collection: 'media',
      data: { alt: 'metadata only' },
      file: await imageFile(),
      user,
    })
    mediaIds.push(asset.id)

    const updated = await payload.update({
      collection: 'media',
      id: asset.id,
      data: { alt: 'renamed at the cap' },
      user,
    })
    expect(updated.alt).toEqual('renamed at the cap')
  })

  it('refuses a member beyond the seat count on a shared team', async () => {
    const colleague = await createTestUser(payload, { prefix: 'quota-mate' })
    const third = await createTestUser(payload, { prefix: 'quota-third' })
    const shared = await payload.create({
      collection: 'teams',
      data: { name: `Quota team ${uid()}`, owner: user.id },
      user,
    })

    // A shared team needs a *team* plan, and a team plan needs more than one seat
    // — so this cannot reuse `tinyPlan`, which is single-seat and individual. Two
    // seats, then, and the third member is the one that must be refused.
    const teamPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `quota-team-plan-${uid()}`,
        name: 'Quota Team',
        kind: 'team',
        isPublic: false,
        features: { seats: 2, maxInvitations: 1, maxTemplates: 1, storageMb: 1 },
      },
    })
    // Move the subscription onto the shared team — seats only mean something
    // there, and a team may hold only one live subscription.
    await payload.update({
      collection: 'subscriptions',
      id: subscriptionId!,
      data: { team: shared.id, plan: teamPlan.id },
    })

    await expect(
      payload.update({
        collection: 'teams',
        id: shared.id,
        data: {
          members: [
            { member: user.id, role: ['owner'] },
            { member: colleague.id, role: ['member'] },
            { member: third.id, role: ['member'] },
          ],
        },
        user,
      }),
    ).rejects.toThrow(/seat/)

    await deleteDocs(payload, 'teams', [shared.id])
    await deleteUsers(payload, [colleague.id, third.id])

    // Restore *both* — putting the team back without the plan would leave a team
    // plan on a personal space, which `assertPlanFitsSpace` refuses.
    await payload.update({
      collection: 'subscriptions',
      id: subscriptionId!,
      data: { team: team.id, plan: tinyPlan.id },
    })
    // Only once nothing points at it.
    await deleteDocs(payload, 'plans', [teamPlan.id])
  })

  it('exempts admins, so an operator is never blocked by a customer plan', async () => {
    const admin = await createTestUser(payload, { roles: ['admin'], prefix: 'quota-admin' })
    const doc = await payload.create({
      collection: 'invitations',
      data: { title: `Admin invite ${uid()}`, team: team.id },
      user: admin,
    })
    invitationIds.push(doc.id)
    expect(doc.id).toBeTruthy()
    await deleteUsers(payload, [admin.id])
  })

  it('honours the server-only `skipQuotaEnforcement` context flag', async () => {
    const doc = await payload.create({
      collection: 'invitations',
      data: { title: `Bypass invite ${uid()}` },
      user,
      context: { skipQuotaEnforcement: true },
    })
    invitationIds.push(doc.id)
    expect(doc.id).toBeTruthy()
  })
})
