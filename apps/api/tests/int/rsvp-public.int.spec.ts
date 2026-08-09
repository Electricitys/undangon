import { Payload, PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Invitation, User } from '@/payload-types'
import {
  GuestPublicHandler,
  GuestRsvpHandler,
} from '@/collections/Guests/endpoints/guest-public'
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
 * The anonymous half of the guest feature — the **first anonymous write** in this
 * system, reached with nothing but a guest's code.
 *
 * The guarantees under test are the ones the public document handler already
 * establishes for reads, extended to a write: no credentials, published
 * invitations only, a uniform 404 for every kind of miss, and a response
 * whitelist that never leaks the host's contact details for their own guests.
 *
 * Handlers are called with a hand-built request — no user, no token — exactly as
 * `public-endpoints.int.spec.ts` does, because that is what an anonymous caller
 * actually is.
 */
describe('Public guest + RSVP endpoints', () => {
  let owner: User
  let published: Invitation
  let draft: Invitation
  let guestCode: string
  let draftGuestCode: string
  let guestId: number

  const createdInvitations: number[] = []
  const createdGuests: number[] = []
  const createdPlans: number[] = []
  const createdSubscriptions: number[] = []

  const anon = (routeParams: Record<string, unknown>, body?: unknown) =>
    ({
      payload,
      routeParams,
      headers: new Headers(),
      json: async () => body,
    }) as unknown as PayloadRequest

  const getGuest = async (slug: unknown, code: unknown) => {
    const res = await GuestPublicHandler(anon({ slug, code }))
    return { status: res.status, body: await res.json() }
  }

  const postRsvp = async (code: unknown, body: unknown) => {
    const res = await GuestRsvpHandler(anon({ code }, body))
    return { status: res.status, body: await res.json() }
  }

  beforeAll(async () => {
    payload = await initPayload()

    owner = await createTestUser(payload, { prefix: 'rsvp-owner' })
    const team = await ensurePersonalTeam(payload, owner.id)
    const granted = await grantTeamPlan(payload, team.id, { maxGuests: 20 })
    createdPlans.push(granted.planId)
    createdSubscriptions.push(granted.subscriptionId)

    published = await payload.create({
      collection: 'invitations',
      data: { title: `RSVP Live ${uid()}`, data: { state: 'production', pages: [] } },
      user: owner,
      // New invitations are drafted by `invitationStateBeforeChange`; a fixture
      // that must be born live says so, the same way the publish endpoint does.
      context: { allowInvitationStateChange: true },
    })
    createdInvitations.push(published.id)

    draft = await payload.create({
      collection: 'invitations',
      data: { title: `RSVP Draft ${uid()}`, data: { state: 'draft', pages: [] } },
      user: owner,
    })
    createdInvitations.push(draft.id)

    const guest = await payload.create({
      collection: 'guests',
      data: {
        invitation: published.id,
        name: 'Budi',
        salutation: 'Bapak',
        phone: '08123456789',
        email: 'budi@example.com',
        group: 'Kantor',
        seats: 2,
      },
      user: owner,
    })
    createdGuests.push(guest.id)
    guestId = guest.id
    guestCode = guest.code as string

    const draftGuest = await payload.create({
      collection: 'guests',
      data: { invitation: draft.id, name: 'Too Early' },
      user: owner,
    })
    createdGuests.push(draftGuest.id)
    draftGuestCode = draftGuest.code as string
  })

  beforeEach(() => {
    // Windows are process-global, so one spec's burst would otherwise trip the
    // next spec's first request.
    __resetRateLimits()
  })

  afterAll(async () => {
    await deleteDocs(payload, 'guests', createdGuests)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteUsers(payload, [owner.id])
  })

  describe('GET the addressed guest', () => {
    it('resolves a guest with no credentials at all', async () => {
      const { status, body } = await getGuest(published.slug, guestCode)

      expect(status).toBe(200)
      expect(body.name).toBe('Budi')
      expect(body.salutation).toBe('Bapak')
      expect(body.seats).toBe(2)
      expect(body.rsvp.status).toBe('pending')
    })

    it('leaks nothing the guest does not already know about themselves', async () => {
      const { body } = await getGuest(published.slug, guestCode)

      // A leaked link should expose one person, not the host's address book.
      expect(body).not.toHaveProperty('phone')
      expect(body).not.toHaveProperty('email')
      expect(body).not.toHaveProperty('team')
      expect(body).not.toHaveProperty('group')
      expect(body).not.toHaveProperty('delivery')
    })

    it('404s an unknown code', async () => {
      const { status } = await getGuest(published.slug, 'nosuchcodehere')
      expect(status).toBe(404)
    })

    it('404s a real code on the wrong invitation', async () => {
      // Otherwise appending someone else's `?to=` to your own invitation would
      // render their name on your page.
      const { status } = await getGuest(draft.slug, guestCode)
      expect(status).toBe(404)
    })

    it('404s while the invitation is still a draft', async () => {
      const { status } = await getGuest(draft.slug, draftGuestCode)
      expect(status).toBe(404)
    })

    it('records the open, so a host can tell "not answered" from "never saw it"', async () => {
      await getGuest(published.slug, guestCode)

      const doc = await payload.findByID({
        collection: 'guests',
        id: guestId,
        depth: 0,
        overrideAccess: true,
      })

      expect(doc.openedAt).toBeTruthy()
      expect(doc.openCount ?? 0).toBeGreaterThan(0)
    })

    it('throttles repeated opens rather than counting every image reload', async () => {
      await getGuest(published.slug, guestCode)
      const first = await payload.findByID({
        collection: 'guests',
        id: guestId,
        depth: 0,
        overrideAccess: true,
      })

      await getGuest(published.slug, guestCode)
      const second = await payload.findByID({
        collection: 'guests',
        id: guestId,
        depth: 0,
        overrideAccess: true,
      })

      expect(second.openCount).toBe(first.openCount)
    })
  })

  describe('POST the RSVP', () => {
    it('records an answer from an anonymous caller', async () => {
      const { status, body } = await postRsvp(guestCode, {
        status: 'attending',
        partySize: 2,
        message: 'Sampai jumpa!',
      })

      expect(status).toBe(200)
      expect(body.rsvp.status).toBe('attending')
      expect(body.rsvp.partySize).toBe(2)
      expect(body.rsvp.respondedAt).toBeTruthy()
    })

    it('replaces the previous answer instead of accumulating', async () => {
      await postRsvp(guestCode, { status: 'attending', partySize: 2 })
      const { body } = await postRsvp(guestCode, { status: 'maybe', partySize: 1 })

      expect(body.rsvp.status).toBe('maybe')
      expect(body.rsvp.partySize).toBe(1)
    })

    it('clamps the party size to the seats allotted rather than rejecting', async () => {
      // Losing "they are coming" because someone typed 9 into a phone would be
      // the wrong trade.
      const { status, body } = await postRsvp(guestCode, {
        status: 'attending',
        partySize: 9,
      })

      expect(status).toBe(200)
      expect(body.rsvp.partySize).toBe(2)
    })

    it('zeroes the party size when the answer is no', async () => {
      const { body } = await postRsvp(guestCode, { status: 'not_attending' })
      expect(body.rsvp.partySize).toBe(0)
    })

    it('refuses `pending` — that is the absence of an answer, not an answer', async () => {
      const { status } = await postRsvp(guestCode, { status: 'pending' })
      expect(status).toBe(400)
    })

    it('404s an unknown code', async () => {
      const { status } = await postRsvp('nosuchcodehere', { status: 'attending' })
      expect(status).toBe(404)
    })

    it('404s a guest whose invitation is not published', async () => {
      const { status } = await postRsvp(draftGuestCode, { status: 'attending' })
      expect(status).toBe(404)
    })

    it('trips the rate limiter, and says when to come back', async () => {
      let last = { status: 200, body: {} as { errors?: unknown[] } }

      for (let i = 0; i < 12; i += 1) {
        last = await postRsvp(guestCode, { status: 'attending' })
      }

      expect(last.status).toBe(429)
    })
  })
})
