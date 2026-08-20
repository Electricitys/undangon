import type { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Invitation, Plan, Team, User } from '@/payload-types'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  imageFile,
  initPayload,
  uid,
} from './helpers'
import { OrderRequestHandler } from '@/collections/Orders/endpoints/order-request'
import {
  TeamJoinDecideHandler,
  TeamJoinHandler,
  TeamJoinLinkRegenerateHandler,
  TeamJoinPreviewHandler,
} from '@/collections/Teams/endpoints/team-join'
import { seatGraceDeadline } from '@/utils/team-seats'
import { getWritableTeamIds } from '@/utils/content-access'

let payload: Payload

/**
 * Seats are enforced in two halves and the halves must agree: `enforceSeatQuota`
 * stops a team growing past its allowance, and `getWritableTeamIds` stops a team
 * that is *already* past it from having more people editing than it pays for.
 *
 * The assertions worth caring about are the ones that check the **seated member is
 * unaffected**, not just that the unseated one is blocked — a bug in seat maths
 * that silently strips write access from paying customers is far worse than one
 * that over-grants, and only the positive case catches it.
 */
describe('Team seats', () => {
  let owner: User
  let seated: User
  let unseated: User
  let outsider: User
  let admin: User
  let team: Team
  let plan: Plan
  let subscriptionId: number
  const createdOrders: number[] = []
  const createdInvitations: number[] = []
  const createdRequests: number[] = []
  const createdMedia: number[] = []

  const order = async (body: unknown, user?: User) => {
    const req = { payload, user, json: async () => body } as unknown as PayloadRequest
    const res = await OrderRequestHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const joinPreview = async (code: unknown, user?: User) => {
    const req = { payload, user, routeParams: { code } } as unknown as PayloadRequest
    const res = await TeamJoinPreviewHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const join = async (code: unknown, user?: User) => {
    const req = { payload, user, routeParams: { code } } as unknown as PayloadRequest
    const res = await TeamJoinHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const decide = async (id: number, decision: string, user?: User) => {
    const req = {
      payload,
      user,
      routeParams: { id: String(id) },
      json: async () => ({ decision }),
    } as unknown as PayloadRequest
    const res = await TeamJoinDecideHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const regenerate = async (id: number, user?: User) => {
    const req = { payload, user, routeParams: { id: String(id) } } as unknown as PayloadRequest
    const res = await TeamJoinLinkRegenerateHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  /** Re-reads the team, because the seat helpers all take the live document. */
  const reload = async (): Promise<Team> =>
    (await payload.findByID({
      collection: 'teams',
      id: team.id,
      depth: 0,
      overrideAccess: true,
    })) as Team

  const canWrite = async (user: User): Promise<boolean> => {
    const req = { payload } as unknown as PayloadRequest
    return (await getWritableTeamIds(req, user.id)).includes(team.id)
  }

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'seat-owner' })
    seated = await createTestUser(payload, { prefix: 'seat-in' })
    unseated = await createTestUser(payload, { prefix: 'seat-out' })
    outsider = await createTestUser(payload, { prefix: 'seat-none' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'seat-admin' })

    plan = await payload.create({
      collection: 'plans',
      data: {
        slug: `seat-plan-${uid()}`,
        name: 'Seat Plan',
        kind: 'team',
        interval: 'monthly',
        priceCents: 10_000_000,
        seatPriceCents: 2_500_000,
        isPublic: false,
        features: { seats: 2, maxInvitations: null, maxTemplates: null, storageMb: null },
      },
    })

    // Three members on a two-seat plan: owner + seated hold the seats, `unseated`
    // is the third. Built with the bypass because the point of this fixture is the
    // *already over* state, which the growth check exists to prevent.
    team = (await payload.create({
      collection: 'teams',
      data: {
        name: `Seat Team ${uid()}`,
        owner: owner.id,
        members: [
          { member: owner.id, role: ['owner'] },
          { member: seated.id, role: ['member'] },
          { member: unseated.id, role: ['member'] },
        ],
      },
      overrideAccess: true,
      context: { skipQuotaEnforcement: true },
    })) as Team

    const subscription = await payload.create({
      collection: 'subscriptions',
      data: { team: team.id, plan: plan.id, status: 'active' },
    })
    subscriptionId = subscription.id
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', createdMedia)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'team-join-requests', createdRequests)
    await deleteDocs(payload, 'orders', createdOrders)
    await deleteDocs(payload, 'subscriptions', [subscriptionId])
    await deleteDocs(payload, 'teams', [team?.id])
    await deleteDocs(payload, 'plans', [plan?.id])
    await deleteUsers(payload, [owner?.id, seated?.id, unseated?.id, outsider?.id, admin?.id])
  })

  // --- buying ------------------------------------------------------------
  describe('buying seats', () => {
    it('prices from the plan and ignores anything the client sends', async () => {
      const { status, body } = await order(
        { type: 'seat_addon', teamId: team.id, quantity: 3, amountCents: 1 },
        owner,
      )

      expect(status).toEqual(201)
      expect(body.amountCents).toEqual(7_500_000) // 3 × Rp 25.000
      createdOrders.push(body.id)
    })

    it('refuses a member who is not the owner', async () => {
      await payload.update({
        collection: 'orders',
        id: createdOrders[0]!,
        data: { status: 'canceled' },
        overrideAccess: true,
      })

      const { status } = await order(
        { type: 'seat_addon', teamId: team.id, quantity: 1 },
        seated,
      )
      // Buying commits the team to a transfer, so it is the owner's call.
      expect(status).toEqual(403)
    })

    it('refuses a personal space', async () => {
      const personal = await payload.find({
        collection: 'teams',
        where: { and: [{ isPersonal: { equals: true } }, { owner: { equals: owner.id } }] },
        limit: 1,
        overrideAccess: true,
      })

      const { status, body } = await order(
        { type: 'seat_addon', teamId: personal.docs[0]!.id, quantity: 1 },
        owner,
      )
      expect(status).toEqual(400)
      expect(JSON.stringify(body)).toMatch(/personal space is always one seat/i)
    })

    it('refuses a team with no live subscription, and a plan with no seat price', async () => {
      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { status: 'canceled' },
        overrideAccess: true,
      })

      const noSub = await order({ type: 'seat_addon', teamId: team.id, quantity: 1 }, owner)
      expect(noSub.status).toEqual(400)
      expect(JSON.stringify(noSub.body)).toMatch(/Upgrade the space first/i)

      // Restore on a plan that sells no seats.
      const freeish = await payload.create({
        collection: 'plans',
        data: {
          slug: `seat-nosell-${uid()}`,
          name: 'No Seats',
          kind: 'team',
          isPublic: false,
          features: { seats: 2 },
        },
      })
      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { plan: freeish.id, status: 'active' },
        overrideAccess: true,
      })

      const noPrice = await order({ type: 'seat_addon', teamId: team.id, quantity: 1 }, owner)
      expect(noPrice.status).toEqual(400)
      expect(JSON.stringify(noPrice.body)).toMatch(/does not sell extra seats/i)

      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { plan: plan.id, status: 'active' },
        overrideAccess: true,
      })
      await deleteDocs(payload, 'plans', [freeish.id])
    })

    it('raises the seat count by exactly the quantity when marked paid', async () => {
      const requested = await order(
        { type: 'seat_addon', teamId: team.id, quantity: 2 },
        owner,
      )
      expect(requested.status).toEqual(201)
      createdOrders.push(requested.body.id)

      await payload.update({
        collection: 'orders',
        id: requested.body.id,
        data: { status: 'paid' },
        user: admin,
      })

      const subscription = await payload.findByID({
        collection: 'subscriptions',
        id: subscriptionId,
      })
      // 2 from the plan + 2 bought. Additive, not a replacement — writing the
      // quantity alone would *reduce* a team that had bought seats before.
      expect(subscription.seats).toEqual(4)
    })

    it('does not re-provision when a paid seat order is edited again', async () => {
      await payload.update({
        collection: 'orders',
        id: createdOrders[createdOrders.length - 1]!,
        data: { note: 'reconciled' },
        user: admin,
      })

      const subscription = await payload.findByID({
        collection: 'subscriptions',
        id: subscriptionId,
      })
      expect(subscription.seats).toEqual(4)
    })

    it('carries purchased seats across a plan change', async () => {
      const other = await payload.create({
        collection: 'plans',
        data: {
          slug: `seat-other-${uid()}`,
          name: 'Other Plan',
          kind: 'team',
          interval: 'monthly',
          priceCents: 20_000_000,
          isPublic: false,
          features: { seats: 3 },
        },
      })

      const upgrade = await order({ type: 'subscription', planId: other.id, teamId: team.id }, owner)
      createdOrders.push(upgrade.body.id)
      await payload.update({
        collection: 'orders',
        id: upgrade.body.id,
        data: { status: 'paid' },
        user: admin,
      })

      const subscription = await payload.findByID({
        collection: 'subscriptions',
        id: subscriptionId,
      })
      // Seats the team *paid for* must survive changing plan. Before this was
      // carried explicitly, provisioning dropped them whenever it created a row.
      expect(subscription.seats).toEqual(4)

      // Put it back for the seat-cutoff tests below.
      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { plan: plan.id, seats: 2 },
        overrideAccess: true,
      })
      await deleteDocs(payload, 'plans', [other.id])
    })
  })

  // --- the read/write split ----------------------------------------------
  describe('an over-seat team', () => {
    it('keeps everyone reading', async () => {
      const asUnseated = await payload.find({
        collection: 'teams',
        where: { id: { equals: team.id } },
        overrideAccess: false,
        user: unseated,
      })
      // Losing a seat must not hide the space. They contributed to it.
      expect(asUnseated.totalDocs).toEqual(1)
    })

    it('lets seated members write and blocks the unseated one', async () => {
      expect(await canWrite(owner)).toBe(true)
      // The assertion that matters: a paying, seated member is untouched.
      expect(await canWrite(seated)).toBe(true)
      expect(await canWrite(unseated)).toBe(false)
      expect(await canWrite(outsider)).toBe(false)
    })

    it('blocks the unseated member from creating, updating and uploading', async () => {
      const created = await payload.create({
        collection: 'invitations',
        data: { title: `Seated ${uid()}`, team: team.id },
        user: seated,
        overrideAccess: false,
      })
      createdInvitations.push(created.id)

      // Create — via `attachTeamBeforeChange`. The message has to name the *seat*,
      // not membership: they are in the team, and "you are not a member" would be
      // both untrue and unactionable. It also has to be a 403 rather than the
      // generic 500 Payload gives an unrecognized throw.
      const refusal = await payload
        .create({
          collection: 'invitations',
          data: { title: `Unseated ${uid()}`, team: team.id },
          user: unseated,
          overrideAccess: false,
        })
        .then(() => null)
        .catch((e: unknown) => e as { status?: number; message?: string })

      expect(refusal?.status).toEqual(403)
      expect(refusal?.message).toMatch(/read-only/i)

      // Update — via `contentManage`.
      await expect(
        payload.update({
          collection: 'invitations',
          id: created.id,
          data: { description: 'nope' },
          user: unseated,
          overrideAccess: false,
        }),
      ).rejects.toThrow()

      // ...and the same document updates fine for the seated member, so the
      // failure above is about the seat and not about the document.
      const edited = await payload.update({
        collection: 'invitations',
        id: created.id,
        data: { description: 'yes' },
        user: seated,
        overrideAccess: false,
      })
      expect(edited.description).toEqual('yes')

      // Upload — via `canManageMedia`.
      const asset = await payload.create({
        collection: 'media',
        data: { alt: 'seated upload', team: team.id },
        file: await imageFile(),
        user: seated,
        overrideAccess: false,
      })
      createdMedia.push(asset.id)

      await expect(
        payload.create({
          collection: 'media',
          data: { alt: 'unseated upload', team: team.id },
          file: await imageFile(),
          user: unseated,
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    })

    it('lets the unseated member still read the content', async () => {
      const found = await payload.find({
        collection: 'invitations',
        where: { team: { equals: team.id } },
        overrideAccess: false,
        user: unseated,
      })
      // Read-only, not invisible — the whole point of the policy.
      expect(found.totalDocs).toBeGreaterThan(0)
    })

    it('restores write access the moment a seat is bought', async () => {
      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { seats: 3 },
        overrideAccess: true,
      })

      expect(await canWrite(unseated)).toBe(true)

      // Nothing was added or removed from the team to make that happen.
      const current = await reload()
      expect(current.members?.length).toEqual(3)

      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { seats: 2 },
        overrideAccess: true,
      })
    })
  })

  // --- grace ---------------------------------------------------------------
  describe('the grace window', () => {
    it('keeps everyone writing while it runs, and only the seated after it ends', async () => {
      await payload.update({
        collection: 'teams',
        id: team.id,
        data: { seatGraceUntil: seatGraceDeadline(), seatGraceSeats: 5 },
        overrideAccess: true,
      })

      expect(await canWrite(unseated)).toBe(true)

      // Expire it.
      await payload.update({
        collection: 'teams',
        id: team.id,
        data: { seatGraceUntil: new Date(Date.now() - 60_000).toISOString() },
        overrideAccess: true,
      })

      expect(await canWrite(unseated)).toBe(false)
      expect(await canWrite(seated)).toBe(true)
    })

    it('never reduces seats below the current entitlement', async () => {
      // A stale, smaller grace stamp must not pull a healthy team down — the
      // helper takes the maximum, so its failure mode is being too generous.
      await payload.update({
        collection: 'teams',
        id: team.id,
        data: { seatGraceUntil: seatGraceDeadline(), seatGraceSeats: 1 },
        overrideAccess: true,
      })

      expect(await canWrite(seated)).toBe(true)

      await payload.update({
        collection: 'teams',
        id: team.id,
        data: { seatGraceUntil: null, seatGraceSeats: null },
        overrideAccess: true,
      })
    })
  })

  // --- the join link -------------------------------------------------------
  describe('the join link', () => {
    it('gives every shared team a code, and personal spaces none', async () => {
      const current = await reload()
      expect(current.joinCode).toBeTruthy()

      const personal = await payload.find({
        collection: 'teams',
        where: { and: [{ isPersonal: { equals: true } }, { owner: { equals: owner.id } }] },
        limit: 1,
        overrideAccess: true,
      })
      // A code on a personal space would be a link into someone's private workspace.
      expect(personal.docs[0]?.joinCode ?? null).toBeNull()
    })

    it('previews the team behind a code without exposing anything else', async () => {
      const current = await reload()
      const { status, body } = await joinPreview(current.joinCode, outsider)

      expect(status).toEqual(200)
      expect(body.team.name).toEqual(current.name)
      // A link-holder is not a member: no roster, no plan, no content.
      expect(Object.keys(body.team).sort()).toEqual(['id', 'name'])
      expect(body.alreadyMember).toBe(false)
    })

    it('404s an unknown code', async () => {
      const { status } = await joinPreview(`nope${uid()}`, outsider)
      expect(status).toEqual(404)
    })

    it('creates a pending request that holds no seat', async () => {
      const current = await reload()
      const before = (await reload()).members?.length ?? 0

      const { status, body } = await join(current.joinCode, outsider)
      expect(status).toEqual(201)
      expect(body.status).toEqual('pending')
      createdRequests.push(body.id)

      // Asking is not joining — the seat count cannot move until the owner acts.
      expect((await reload()).members?.length).toEqual(before)
    })

    it('is idempotent — asking twice returns the same request', async () => {
      const current = await reload()
      const { status, body } = await join(current.joinCode, outsider)
      expect(status).toEqual(200)
      expect(body.alreadyRequested).toBe(true)
      expect(body.id).toEqual(createdRequests[0])
    })

    it('rejects an anonymous join', async () => {
      const current = await reload()
      const { status } = await join(current.joinCode)
      expect(status).toEqual(403)
    })

    it('lets only the owner decide', async () => {
      const { status } = await decide(createdRequests[0]!, 'approved', seated)
      // 404, not 403 — someone else's queue should not be confirmed to exist.
      expect(status).toEqual(404)
    })

    it('fails approval past the seat limit with the seat message, not a second rule', async () => {
      const { status, body } = await decide(createdRequests[0]!, 'approved', owner)

      // The team is already over its two seats, so this must be refused — and by
      // `enforceSeatQuota`, which is why the wording is about seats.
      expect(status).toBeGreaterThanOrEqual(400)
      expect(JSON.stringify(body)).toMatch(/seat/i)

      // Nothing partially applied: the request is still pending and nobody joined.
      const request = await payload.findByID({
        collection: 'team-join-requests',
        id: createdRequests[0]!,
      })
      expect(request.status).toEqual('pending')
      expect((await reload()).members?.length).toEqual(3)
    })

    it('approves once there is room, and adds the member', async () => {
      await payload.update({
        collection: 'subscriptions',
        id: subscriptionId,
        data: { seats: 4 },
        overrideAccess: true,
      })

      const { status, body } = await decide(createdRequests[0]!, 'approved', owner)
      expect(status).toEqual(200)
      expect(body.status).toEqual('approved')
      expect((await reload()).members?.length).toEqual(4)
    })

    it('regenerating the code invalidates the old link', async () => {
      const before = await reload()
      const { status, body } = await regenerate(team.id, owner)

      expect(status).toEqual(200)
      expect(body.joinCode).not.toEqual(before.joinCode)

      // The old link is now indistinguishable from one that never existed.
      const stale = await joinPreview(before.joinCode, outsider)
      expect(stale.status).toEqual(404)
    })

    it('lets only the owner regenerate', async () => {
      const { status } = await regenerate(team.id, seated)
      expect(status).toEqual(404)
    })
  })

  // --- the growth check ----------------------------------------------------
  //
  // Two layers, asserted separately because they fail for different reasons and
  // a regression in either one is invisible behind the other.
  it('refuses a team created over its seat allowance', async () => {
    const a = await createTestUser(payload, { prefix: 'seat-bulk-a' })
    const b = await createTestUser(payload, { prefix: 'seat-bulk-b' })

    const bulk = {
      name: `Bulk ${uid()}`,
      owner: a.id,
      members: [
        { member: a.id, role: ['owner' as const] },
        { member: b.id, role: ['member' as const] },
      ],
    }

    // Outer layer: a customer cannot create a shared team at all — teams are
    // bought (`Orders` → `provisionTeam`), so the bulk-members bypass this test
    // was written for is now unreachable over HTTP before seats are even counted.
    await expect(
      payload.create({ collection: 'teams', data: bulk, user: a, overrideAccess: false }),
    ).rejects.toThrow(/not allowed/i)

    // Inner layer: the seat check on `create` itself, reached the only way it
    // still can be — a server-side caller acting for a customer. `create` used to
    // be exempt here, which made the whole limit bypassable by seeding the
    // members array, and that must stay closed independently of the access rule
    // above.
    await expect(
      payload.create({ collection: 'teams', data: bulk, user: a, overrideAccess: true }),
    ).rejects.toThrow(/seat/i)

    await deleteUsers(payload, [a.id, b.id])
  })
})
