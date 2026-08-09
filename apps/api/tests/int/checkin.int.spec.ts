import { Payload, PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Invitation, User } from '@/payload-types'
import {
  CheckinCodeHandler,
  CheckinScanHandler,
  CheckinSessionHandler,
} from '@/collections/Guests/endpoints/checkin'
import { __resetRateLimits } from '@/utils/rate-limit'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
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
 * QR check-in: minting the usher link, and scanning through it.
 *
 * Two behaviours here are deliberate design rather than implementation detail,
 * and both are asserted:
 *
 * - **The scan is idempotent.** At a door, a repeat scan is the normal case — two
 *   ushers, a hesitant guest, a phone that did not obviously succeed. It must
 *   report the original arrival time, not an error. That contract is also what
 *   would make an offline retry queue cheap to add later.
 * - **A guest from another event is a 404, not a 403.** Telling an usher that a
 *   code is valid *somewhere* leaks that another event exists.
 */
describe('QR check-in', () => {
  let owner: User
  let stranger: User
  let invitation: Invitation
  let otherInvitation: Invitation
  let checkinCode: string
  let guestCode: string
  let guestId: number
  let otherGuestCode: string

  const createdInvitations: number[] = []
  const createdGuests: number[] = []
  const createdPlans: number[] = []
  const createdSubscriptions: number[] = []

  const authed = (user: User | null, routeParams: Record<string, unknown>, body?: unknown) =>
    ({
      payload,
      user,
      routeParams,
      headers: new Headers(),
      json: async () => body,
    }) as unknown as PayloadRequest

  const mintCode = async (user: User | null, id: number | string) => {
    const res = await CheckinCodeHandler(authed(user, { id: String(id) }))
    return { status: res.status, body: await res.json() }
  }

  const session = async (code: unknown) => {
    const res = await CheckinSessionHandler(authed(null, { code }))
    return { status: res.status, body: await res.json() }
  }

  const scan = async (code: unknown, body: unknown) => {
    const res = await CheckinScanHandler(authed(null, { code }, body))
    return { status: res.status, body: await res.json() }
  }

  beforeAll(async () => {
    payload = await initPayload()

    owner = await createTestUser(payload, { prefix: 'checkin-owner' })
    stranger = await createTestUser(payload, { prefix: 'checkin-stranger' })

    const team = await ensurePersonalTeam(payload, owner.id)
    const granted = await grantTeamPlan(payload, team.id, {
      maxGuests: 20,
      guestCheckin: true,
    })
    createdPlans.push(granted.planId)
    createdSubscriptions.push(granted.subscriptionId)

    invitation = await payload.create({
      collection: 'invitations',
      data: { title: `Checkin ${uid()}` },
      user: owner,
    })
    createdInvitations.push(invitation.id)

    otherInvitation = await payload.create({
      collection: 'invitations',
      data: { title: `Checkin Other ${uid()}` },
      user: owner,
    })
    createdInvitations.push(otherInvitation.id)

    const guest = await payload.create({
      collection: 'guests',
      data: { invitation: invitation.id, name: 'Budi', seats: 3 },
      user: owner,
    })
    createdGuests.push(guest.id)
    guestId = guest.id
    guestCode = guest.code as string

    const otherGuest = await payload.create({
      collection: 'guests',
      data: { invitation: otherInvitation.id, name: 'Wrong Event' },
      user: owner,
    })
    createdGuests.push(otherGuest.id)
    otherGuestCode = otherGuest.code as string

    const minted = await mintCode(owner, invitation.id)
    checkinCode = minted.body.checkinCode
  })

  beforeEach(() => {
    __resetRateLimits()
  })

  afterAll(async () => {
    await deleteDocs(payload, 'guests', createdGuests)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteUsers(payload, [owner.id, stranger.id])
  })

  describe('minting the usher link', () => {
    it('gives the host a code', () => {
      expect(checkinCode).toMatch(/^[a-z0-9]{16}$/)
    })

    it('rotates on a second call, which is how a shared code is revoked', async () => {
      const again = await mintCode(owner, invitation.id)
      const rotated = again.body.checkinCode

      expect(rotated).not.toBe(checkinCode)
      expect((await session(checkinCode)).status).toBe(404)
      expect((await session(rotated)).status).toBe(200)

      checkinCode = rotated
    })

    it('refuses a plan without check-in, and names the plan', async () => {
      const basic = await createTestUser(payload, { prefix: 'checkin-basic' })
      const basicTeam = await ensurePersonalTeam(payload, basic.id)
      const granted = await grantTeamPlan(payload, basicTeam.id, {
        maxGuests: 50,
        guestCheckin: false,
      })
      createdPlans.push(granted.planId)
      createdSubscriptions.push(granted.subscriptionId)

      const basicInvitation = await payload.create({
        collection: 'invitations',
        data: { title: `Checkin Basic ${uid()}` },
        user: basic,
      })
      createdInvitations.push(basicInvitation.id)

      const { status, body } = await mintCode(basic, basicInvitation.id)

      expect(status).toBe(400)
      expect(body.errors[0].message).toMatch(/not included in your Plan Fixture plan/i)

      await deleteUsers(payload, [basic.id])
    })

    it("404s an invitation the caller does not own, without confirming it exists", async () => {
      const { status } = await mintCode(stranger, invitation.id)
      expect(status).toBe(404)
    })

    it('403s an anonymous caller', async () => {
      const { status } = await mintCode(null, invitation.id)
      expect(status).toBe(403)
    })
  })

  describe('the usher session', () => {
    it('resolves the event and its totals with no account', async () => {
      const { status, body } = await session(checkinCode)

      expect(status).toBe(200)
      expect(body.invitation.title).toBe(invitation.title)
      expect(body.guests.total).toBe(1)
      expect(body.guests.checkedIn).toBe(0)
    })

    it('does not hand over the guest list', async () => {
      const { body } = await session(checkinCode)

      // A leaked door code must not be worth three hundred names and phone
      // numbers. Guests are revealed one at a time, in exchange for their code.
      expect(body).not.toHaveProperty('guests.docs')
      expect(JSON.stringify(body)).not.toContain('Budi')
    })

    it('404s an unknown code', async () => {
      const { status } = await session('nosuchcheckincode')
      expect(status).toBe(404)
    })
  })

  describe('scanning', () => {
    it('records an arrival', async () => {
      const { status, body } = await scan(checkinCode, { guestCode })

      expect(status).toBe(200)
      expect(body.alreadyCheckedIn).toBe(false)
      expect(body.guest.name).toBe('Budi')
      expect(body.guest.checkedInAt).toBeTruthy()
    })

    it('is idempotent: a second scan reports the original time, not an error', async () => {
      const first = await scan(checkinCode, { guestCode })
      const second = await scan(checkinCode, { guestCode })

      expect(second.status).toBe(200)
      expect(second.body.alreadyCheckedIn).toBe(true)
      expect(second.body.guest.checkedInAt).toBe(first.body.guest.checkedInAt)
    })

    it('defaults the head count to the party that answered', async () => {
      const doc = await payload.findByID({
        collection: 'guests',
        id: guestId,
        depth: 0,
        overrideAccess: true,
      })

      expect(doc.checkin?.checkedInCount).toBe(3) // seats, since no RSVP was given
    })

    it('tells the door only what the door needs', async () => {
      const { body } = await scan(checkinCode, { guestCode })

      expect(body.guest).not.toHaveProperty('phone')
      expect(body.guest).not.toHaveProperty('email')
      expect(body.guest).not.toHaveProperty('code')
    })

    it('404s a guest belonging to another event', async () => {
      const { status } = await scan(checkinCode, { guestCode: otherGuestCode })
      expect(status).toBe(404)
    })

    it('404s an unknown guest code', async () => {
      const { status } = await scan(checkinCode, { guestCode: 'nosuchguestcode' })
      expect(status).toBe(404)
    })

    it('404s an unknown session code', async () => {
      const { status } = await scan('nosuchcheckincode', { guestCode })
      expect(status).toBe(404)
    })

    it('counts the arrivals in the session totals', async () => {
      const { body } = await session(checkinCode)
      expect(body.guests.checkedIn).toBe(1)
    })
  })
})
