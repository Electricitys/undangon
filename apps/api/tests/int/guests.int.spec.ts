import { Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Invitation, User } from '@/payload-types'
import { GuestsBulkHandler } from '@/collections/Guests/endpoints/guests-bulk'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { relId } from '@/utils/rel-id'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  grantTeamPlan,
  initPayload,
  uid,
} from './helpers'

let payload: Payload

/**
 * The guest list itself: how a row is placed, scoped, capped and cleaned up.
 *
 * The assertion that matters most here is the last one — deleting an invitation
 * that has guests must *succeed*. Payload emits `ON DELETE SET NULL` for every
 * relationship, so a `required` reference makes its parent undeletable, and this
 * repo has already shipped that bug six times across billing (PROJECT_BRIEF §10).
 * The guests table is the newest place it could happen, and it holds other
 * people's names and phone numbers, so an orphan here is a data-protection
 * problem rather than a tidiness one.
 */
describe('Guests', () => {
  let owner: User
  let stranger: User
  let ownerTeamId: number
  let invitation: Invitation

  const createdInvitations: number[] = []
  const createdGuests: number[] = []
  const createdPlans: number[] = []
  const createdSubscriptions: number[] = []

  const makeInvitation = async (user: User) => {
    const doc = await payload.create({
      collection: 'invitations',
      data: { title: `Guest Fixture ${uid()}` },
      user,
    })
    createdInvitations.push(doc.id)
    return doc
  }

  const addGuest = async (
    data: Record<string, unknown>,
    user: User = owner,
  ): Promise<{ id: number; code: string }> => {
    const guest = await payload.create({
      collection: 'guests',
      data: { invitation: invitation.id, name: `Guest ${uid()}`, ...data },
      user,
    })
    createdGuests.push(guest.id)
    return { id: guest.id, code: guest.code as string }
  }

  beforeAll(async () => {
    payload = await initPayload()

    owner = await createTestUser(payload, { prefix: 'guest-owner' })
    stranger = await createTestUser(payload, { prefix: 'guest-stranger' })

    ownerTeamId = (await ensurePersonalTeam(payload, owner.id)).id
    // Explicit rather than leaning on the seeded default — see `grantTeamPlan`.
    //
    // Deliberately far above what any spec below needs: the cap is *per
    // invitation* and this invitation is shared, so guests accumulate across
    // every spec in the file. A tight allowance here would make an unrelated
    // spec fail the moment someone added a guest anywhere above it. Every spec
    // that is actually about the cap brings its own invitation and its own plan.
    const granted = await grantTeamPlan(payload, ownerTeamId, { maxGuests: 50 })
    createdPlans.push(granted.planId)
    createdSubscriptions.push(granted.subscriptionId)

    invitation = await makeInvitation(owner)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'guests', createdGuests)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteUsers(payload, [owner.id, stranger.id])
  })

  describe('codes', () => {
    it('assigns a code the client never supplied', async () => {
      const guest = await addGuest({ name: 'Budi' })
      expect(guest.code).toMatch(/^[a-z0-9]{12}$/)
    })

    it('ignores a client-chosen code, because the code is a capability', async () => {
      const guest = await payload.create({
        collection: 'guests',
        data: { invitation: invitation.id, name: 'Sneaky', code: 'guessable' },
        user: owner,
      })
      createdGuests.push(guest.id)

      expect(guest.code).not.toBe('guessable')
    })

    it('gives two guests different codes', async () => {
      const a = await addGuest({ name: 'A' })
      const b = await addGuest({ name: 'B' })
      expect(a.code).not.toBe(b.code)
    })

    it('keeps the code stable across an update', async () => {
      const guest = await addGuest({ name: 'Stable' })

      const updated = await payload.update({
        collection: 'guests',
        id: guest.id,
        data: { name: 'Stable Renamed', code: 'hijack' },
        user: owner,
      })

      expect(updated.code).toBe(guest.code)
    })
  })

  describe('placement', () => {
    it('derives the team from the invitation', async () => {
      const guest = await addGuest({ name: 'Derived' })
      const doc = await payload.findByID({
        collection: 'guests',
        id: guest.id,
        depth: 0,
        overrideAccess: true,
      })

      expect(doc.team).toBe(ownerTeamId)
    })

    it('ignores a client-supplied team, so a guest cannot be planted elsewhere', async () => {
      const strangerTeam = await ensurePersonalTeam(payload, stranger.id)

      const guest = await payload.create({
        collection: 'guests',
        data: { invitation: invitation.id, name: 'Misfiled', team: strangerTeam.id },
        user: owner,
      })
      createdGuests.push(guest.id)

      // `relId`, because a create response populates relationships — comparing the
      // raw value to a number would pass for the wrong reason (never equal).
      expect(relId(guest.team)).toBe(ownerTeamId)
      expect(relId(guest.team)).not.toBe(strangerTeam.id)
    })

    it('refuses a guest with no invitation', async () => {
      await expect(
        payload.create({ collection: 'guests', data: { name: 'Homeless' }, user: owner }),
      ).rejects.toThrow(/must belong to an invitation/i)
    })

    it("refuses an invitation the caller cannot write, without confirming it exists", async () => {
      await expect(
        payload.create({
          collection: 'guests',
          data: { invitation: invitation.id, name: 'Intruder' },
          user: stranger,
        }),
      ).rejects.toThrow(/could not be found/i)
    })
  })

  describe('access', () => {
    // `overrideAccess: false` is required, and is the whole point of these two.
    // The Local API defaults it to **true**, so a `find` that merely passes `user`
    // runs no access control at all — a spec written without it would pass while
    // asserting nothing.
    it("does not show one team's guests to another", async () => {
      await addGuest({ name: 'Private' })

      const seen = await payload.find({
        collection: 'guests',
        where: { invitation: { equals: invitation.id } },
        user: stranger,
        overrideAccess: false,
      })

      expect(seen.docs).toHaveLength(0)
    })

    it('shows the owner their own guests', async () => {
      const seen = await payload.find({
        collection: 'guests',
        where: { invitation: { equals: invitation.id } },
        user: owner,
        overrideAccess: false,
      })

      expect(seen.docs.length).toBeGreaterThan(0)
    })

    it('refuses an unauthenticated read outright', async () => {
      // `canReadGuest` returns `false` rather than an empty filter, so Payload
      // throws instead of returning zero rows. Both would be safe; asserting the
      // throw pins which one it is, because a future refactor that turned it into
      // a filter would be a change worth noticing.
      await expect(
        payload.find({ collection: 'guests', overrideAccess: false }),
      ).rejects.toThrow(/not allowed/i)
    })
  })

  describe('quota', () => {
    it('refuses every guest on a plan with no saved guest list, and says why', async () => {
      const freeUser = await createTestUser(payload, { prefix: 'guest-free' })
      const freeTeam = await ensurePersonalTeam(payload, freeUser.id)
      const granted = await grantTeamPlan(payload, freeTeam.id, { maxGuests: 0 })
      createdPlans.push(granted.planId)
      createdSubscriptions.push(granted.subscriptionId)

      const freeInvitation = await makeInvitation(freeUser)

      await expect(
        payload.create({
          collection: 'guests',
          data: { invitation: freeInvitation.id, name: 'Nope' },
          user: freeUser,
        }),
        // The wording is the point: "allows 0 guests" reads as a bug, and the
        // customer does have a feature here — it is just a different one.
      ).rejects.toThrow(/does not include a saved guest list/i)

      await deleteUsers(payload, [freeUser.id])
    })

    it('counts per invitation, not per team', async () => {
      const capped = await createTestUser(payload, { prefix: 'guest-cap' })
      const cappedTeam = await ensurePersonalTeam(payload, capped.id)
      const granted = await grantTeamPlan(payload, cappedTeam.id, { maxGuests: 2 })
      createdPlans.push(granted.planId)
      createdSubscriptions.push(granted.subscriptionId)

      const first = await makeInvitation(capped)
      const second = await makeInvitation(capped)

      for (const invite of [first, second]) {
        for (let i = 0; i < 2; i += 1) {
          const guest = await payload.create({
            collection: 'guests',
            data: { invitation: invite.id, name: `G${i}` },
            user: capped,
          })
          createdGuests.push(guest.id)
        }
      }

      // Four guests on a two-guest plan is fine, because the allowance is per
      // event. A studio running back-to-back weddings must not find its second
      // one capped by its first.
      await expect(
        payload.create({
          collection: 'guests',
          data: { invitation: first.id, name: 'Third' },
          user: capped,
        }),
      ).rejects.toThrow(/allows 2 guests per invitation/i)

      await deleteUsers(payload, [capped.id])
    })
  })

  describe('bulk import', () => {
    const callBulk = async (user: User | null, body: unknown) => {
      const res = await GuestsBulkHandler({
        payload,
        user,
        json: async () => body,
      } as never)
      return { status: res.status, body: await res.json() }
    }

    it('creates every guest in one call, each with its own code', async () => {
      const bulkUser = await createTestUser(payload, { prefix: 'guest-bulk' })
      const bulkTeam = await ensurePersonalTeam(payload, bulkUser.id)
      const granted = await grantTeamPlan(payload, bulkTeam.id, { maxGuests: 10 })
      createdPlans.push(granted.planId)
      createdSubscriptions.push(granted.subscriptionId)

      const bulkInvitation = await makeInvitation(bulkUser)

      const { status, body } = await callBulk(bulkUser, {
        invitationId: bulkInvitation.id,
        guests: [{ name: 'Ayu' }, { name: 'Budi', phone: '08123' }, { name: 'Citra' }],
      })

      expect(status).toBe(201)
      expect(body.created).toBe(3)
      expect(new Set(body.guests.map((g: { code: string }) => g.code)).size).toBe(3)

      body.guests.forEach((g: { id: number }) => createdGuests.push(g.id))
      await deleteUsers(payload, [bulkUser.id])
    })

    it('refuses a batch that would exceed the cap without importing any of it', async () => {
      const tightUser = await createTestUser(payload, { prefix: 'guest-tight' })
      const tightTeam = await ensurePersonalTeam(payload, tightUser.id)
      const granted = await grantTeamPlan(payload, tightTeam.id, { maxGuests: 2 })
      createdPlans.push(granted.planId)
      createdSubscriptions.push(granted.subscriptionId)

      const tightInvitation = await makeInvitation(tightUser)

      const { status, body } = await callBulk(tightUser, {
        invitationId: tightInvitation.id,
        guests: Array.from({ length: 5 }, (_, i) => ({ name: `Overflow ${i}` })),
      })

      expect(status).toBe(400)
      expect(body.errors[0].message).toMatch(/allows 2 guests per invitation/i)

      // All-or-nothing is the point: a half-imported list leaves the host with no
      // clear idea which names made it.
      const after = await payload.count({
        collection: 'guests',
        where: { invitation: { equals: tightInvitation.id } },
        overrideAccess: true,
      })
      expect(after.totalDocs).toBe(0)

      await deleteUsers(payload, [tightUser.id])
    })

    it('404s for an invitation the caller cannot write', async () => {
      const { status } = await callBulk(stranger, {
        invitationId: invitation.id,
        guests: [{ name: 'Intruder' }],
      })

      expect(status).toBe(404)
    })

    it('403s an anonymous caller', async () => {
      const { status } = await callBulk(null, {
        invitationId: invitation.id,
        guests: [{ name: 'Nobody' }],
      })

      expect(status).toBe(403)
    })
  })

  describe('deleting an invitation', () => {
    it('removes its guests, and does not itself fail', async () => {
      const doomed = await makeInvitation(owner)
      const guest = await payload.create({
        collection: 'guests',
        data: { invitation: doomed.id, name: 'Doomed' },
        user: owner,
      })

      // The whole point. A `required` invitation relationship would make this
      // throw a raw Postgres NOT NULL violation instead — the trap billing fell
      // into six times.
      await expect(
        payload.delete({ collection: 'invitations', id: doomed.id, overrideAccess: true }),
      ).resolves.toBeTruthy()

      const orphans = await payload.count({
        collection: 'guests',
        where: { id: { equals: guest.id } },
        overrideAccess: true,
      })

      // Not merely detached: gone. An orphan row would still hold somebody's
      // name and phone number with nothing left pointing at it.
      expect(orphans.totalDocs).toBe(0)
    })
  })
})
