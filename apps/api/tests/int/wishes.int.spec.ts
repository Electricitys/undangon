import { Payload, PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Invitation, User } from '@/payload-types'
import {
  WishCreateHandler,
  WishesListHandler,
} from '@/collections/Wishes/endpoints/wishes-public'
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
 * The wishes wall — *Ucapan & Doa* — and the code-less half of RSVP.
 *
 * This is the **anonymous write in the system with no capability behind it**: the
 * address is the invitation URL, which is meant to be shared. Every other public
 * write is reached by a ~59-bit code, so the guards asserted here are not defence in
 * depth — several of them are the only defence there is.
 *
 * Two row shapes arrive at the one endpoint: a wish (`name` + `message`) and a bare
 * attendance declaration (`name` + `attendance`, no message) from a reader with no
 * `?to=` code. They share this route precisely so they share those guards.
 *
 * Two assertions matter more than the rest:
 *
 * - **"never moves the number the host caters against."** A declaration is
 *   self-declared. If it could write `guests.rsvp`, an unauthenticated form would be
 *   setting catering figures.
 * - **the last one in "moderation".** A host may hide a wish and may **not** rewrite
 *   it. A guestbook whose owner can edit the words while keeping the attribution is a
 *   forgery tool, and "the panel doesn't offer it" is not a control — the field
 *   access is.
 */
describe('Wishes', () => {
  let owner: User
  let stranger: User
  let published: Invitation
  let draft: Invitation
  let guestCode: string

  const createdInvitations: number[] = []
  const createdGuests: number[] = []
  const createdWishes: number[] = []
  const createdPlans: number[] = []
  const createdSubscriptions: number[] = []

  const anon = (routeParams: Record<string, unknown>, body?: unknown, url = '') =>
    ({
      payload,
      routeParams,
      url,
      headers: new Headers(),
      json: async () => body,
    }) as unknown as PayloadRequest

  const postWish = async (slug: unknown, body: unknown) => {
    const res = await WishCreateHandler(anon({ slug }, body))
    return { status: res.status, body: await res.json() }
  }

  const listWishes = async (slug: unknown, query = '') => {
    const res = await WishesListHandler(
      anon({ slug }, undefined, `http://localhost/api/invitations/public/x/wishes${query}`),
    )
    return { status: res.status, body: await res.json() }
  }

  /** Remembers ids so `afterAll` can clean up rows the endpoint created. */
  const track = async (invitationId: number) => {
    const found = await payload.find({
      collection: 'wishes',
      where: { invitation: { equals: invitationId } },
      limit: 1000,
      depth: 0,
      overrideAccess: true,
    })
    found.docs.forEach((doc) => createdWishes.push(doc.id))
  }

  beforeAll(async () => {
    payload = await initPayload()

    owner = await createTestUser(payload, { prefix: 'wish-owner' })
    stranger = await createTestUser(payload, { prefix: 'wish-stranger' })

    const team = await ensurePersonalTeam(payload, owner.id)
    const granted = await grantTeamPlan(payload, team.id, { maxGuests: 20 })
    createdPlans.push(granted.planId)
    createdSubscriptions.push(granted.subscriptionId)

    published = await payload.create({
      collection: 'invitations',
      data: { title: `Wish Live ${uid()}`, data: { state: 'production', pages: [] } },
      user: owner,
      context: { allowInvitationStateChange: true },
    })
    createdInvitations.push(published.id)

    draft = await payload.create({
      collection: 'invitations',
      data: { title: `Wish Draft ${uid()}`, data: { state: 'draft', pages: [] } },
      user: owner,
    })
    createdInvitations.push(draft.id)

    const guest = await payload.create({
      collection: 'guests',
      data: { invitation: published.id, name: 'Budi', seats: 2 },
      user: owner,
    })
    createdGuests.push(guest.id)
    guestCode = guest.code as string
  })

  beforeEach(() => {
    __resetRateLimits()
  })

  afterAll(async () => {
    await deleteDocs(payload, 'wishes', createdWishes)
    await deleteDocs(payload, 'guests', createdGuests)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteUsers(payload, [owner.id, stranger.id])
  })

  describe('posting', () => {
    it('accepts a wish from someone with no code at all', async () => {
      const { status, body } = await postWish(published.slug, {
        name: 'Rina',
        message: 'Selamat menempuh hidup baru!',
      })
      await track(published.id)

      expect(status).toBe(201)
      expect(body.wish.name).toBe('Rina')
      expect(body.wish.attendance).toBe('unknown')
      // Nobody typed a code, so nothing is vouched for.
      expect(body.wish.verified).toBe(false)
    })

    it('records self-declared attendance without touching the guest RSVP', async () => {
      const { body } = await postWish(published.slug, {
        name: 'Sari',
        message: 'Datang ya!',
        attendance: 'attending',
        to: guestCode,
      })
      await track(published.id)

      expect(body.wish.attendance).toBe('attending')
      expect(body.wish.verified).toBe(true)

      // The whole reason wishes are a separate collection: a public,
      // unauthenticated form must never move a number somebody caters against.
      const guest = await payload.findByID({
        collection: 'guests',
        id: createdGuests[0]!,
        depth: 0,
        overrideAccess: true,
      })
      expect(guest.rsvp?.status ?? 'pending').toBe('pending')
    })

    it('refuses `unknown` as a submitted answer', async () => {
      // `unknown` means "did not say" and is the default; letting a client set it
      // explicitly would make the two indistinguishable.
      const { status } = await postWish(published.slug, {
        name: 'Nope',
        message: 'Hi',
        attendance: 'unknown',
      })
      expect(status).toBe(400)
    })

    it('404s an unpublished invitation', async () => {
      const { status } = await postWish(draft.slug, { name: 'Early', message: 'Hi' })
      expect(status).toBe(404)
    })

    it('404s an unknown slug', async () => {
      const { status } = await postWish('no-such-invitation', {
        name: 'Ghost',
        message: 'Hi',
      })
      expect(status).toBe(404)
    })

    it('ignores a code belonging to another invitation rather than erroring', async () => {
      const otherGuest = await payload.create({
        collection: 'guests',
        data: { invitation: draft.id, name: 'Elsewhere' },
        user: owner,
      })
      createdGuests.push(otherGuest.id)

      const { status, body } = await postWish(published.slug, {
        name: 'Wrong code',
        message: 'Halo semua',
        to: otherGuest.code,
      })
      await track(published.id)

      // The wish is perfectly valid without attribution — a foreign code just
      // earns no badge.
      expect(status).toBe(201)
      expect(body.wish.verified).toBe(false)
    })
  })

  /**
   * The second row shape: a **code-less attendance declaration**, posted by the RSVP
   * block when the reader has no `?to=` code. No message, an answer, and it must
   * never reach the wall or the catering number.
   *
   * These arrive at the same endpoint on purpose — the guards that make an
   * uncapability-protected write survivable live there, and a second route would be
   * a second place to forget one.
   */
  describe('attendance without a code', () => {
    it('accepts a name and an answer with no message', async () => {
      const { status, body } = await postWish(published.slug, {
        name: 'Andi',
        attendance: 'attending',
      })
      await track(published.id)

      expect(status).toBe(201)
      expect(body.ok).toBe(true)

      const stored = await payload.find({
        collection: 'wishes',
        where: {
          and: [
            { invitation: { equals: published.id } },
            { name: { equals: 'Andi' } },
          ],
        },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })

      // NULL, not the empty string — `''` would pass the wall's `IS NOT NULL`
      // filter and render as a blank card on a published page.
      expect(stored.docs[0]?.message ?? null).toBeNull()
      expect(stored.docs[0]?.attendance).toBe('attending')
    })

    it('rejects a submission that says nothing at all', async () => {
      const { status } = await postWish(published.slug, { name: 'Kosong' })
      expect(status).toBe(400)
    })

    it('treats a whitespace-only message as absent rather than invalid', async () => {
      const { status } = await postWish(published.slug, {
        name: 'Spasi',
        message: '   ',
        attendance: 'not_attending',
      })
      await track(published.id)
      expect(status).toBe(201)
    })

    it('keeps declarations off the public wall and out of its totals', async () => {
      const marker = `Wall Check ${uid()}`
      await postWish(published.slug, { name: marker, attendance: 'attending' })
      await track(published.id)

      const { body } = await listWishes(published.slug, '?limit=30')

      expect(body.docs.some((doc: { name: string }) => doc.name === marker)).toBe(
        false,
      )
      // `totalDocs` comes from the same filtered query, so a host reading "N on the
      // page" and a guest counting cards must agree.
      expect(body.docs.length).toBeLessThanOrEqual(body.totalDocs)
      expect(
        body.docs.every((doc: { message: string | null }) => Boolean(doc.message)),
      ).toBe(true)
    })

    it('collapses a double tap into one row', async () => {
      /**
       * **The regression this file exists to catch.** The duplicate guard used to
       * key on `{ message: { equals: body.message } }`, and with no message that
       * compiles to `message = NULL` in the Postgres adapter — which matches
       * nothing, so every retry would store another row. Silently, with no error.
       */
      const name = `Double ${uid()}`
      const first = await postWish(published.slug, { name, attendance: 'attending' })
      const second = await postWish(published.slug, { name, attendance: 'attending' })
      await track(published.id)

      expect(first.status).toBe(201)
      expect(second.status).toBe(201)
      expect(second.body.duplicate).toBe(true)

      const { totalDocs } = await payload.count({
        collection: 'wishes',
        where: {
          and: [{ invitation: { equals: published.id } }, { name: { equals: name } }],
        },
        overrideAccess: true,
      })
      expect(totalDocs).toBe(1)
    })

    it('lets somebody change their mind', async () => {
      // A correction is not a double tap. Rewriting the first row is not an option
      // either — `attendance` is immutable after create, deliberately.
      const name = `Berubah ${uid()}`
      await postWish(published.slug, { name, attendance: 'attending' })
      const changed = await postWish(published.slug, {
        name,
        attendance: 'not_attending',
      })
      await track(published.id)

      expect(changed.body.duplicate).toBeUndefined()

      const { totalDocs } = await payload.count({
        collection: 'wishes',
        where: {
          and: [{ invitation: { equals: published.id } }, { name: { equals: name } }],
        },
        overrideAccess: true,
      })
      expect(totalDocs).toBe(2)
    })

    it('does not quarantine a declaration whose name contains a link', async () => {
      // The link guard scans the message, and there isn't one. Hiding it would put a
      // row into *Needs review* that a host can neither read nor judge.
      const name = 'bit.ly/x'
      const { status } = await postWish(published.slug, {
        name,
        attendance: 'attending',
      })
      await track(published.id)
      expect(status).toBe(201)

      const stored = await payload.find({
        collection: 'wishes',
        where: {
          and: [
            { invitation: { equals: published.id } },
            { name: { equals: name } },
          ],
        },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      expect(stored.docs[0]?.status).toBe('visible')
    })

    it('never moves the number the host caters against', async () => {
      await postWish(published.slug, {
        name: 'Tamu Palsu',
        attendance: 'attending',
        to: guestCode,
      })
      await track(published.id)

      // Even *with* a valid code, this path only earns attribution. `attendingHeads`
      // in the Guests panel reads `guests` and nothing else.
      const guest = await payload.findByID({
        collection: 'guests',
        id: createdGuests[0]!,
        depth: 0,
        overrideAccess: true,
      })
      expect(guest.rsvp?.status ?? 'pending').toBe('pending')
      expect(guest.rsvp?.partySize ?? null).toBeNull()
    })
  })

  describe('spam guards', () => {
    it('answers 201 to a filled honeypot and stores nothing', async () => {
      const before = await payload.count({
        collection: 'wishes',
        where: { invitation: { equals: published.id } },
        overrideAccess: true,
      })

      const { status, body } = await postWish(published.slug, {
        name: 'Bot',
        message: 'Cheap watches',
        website: 'http://spam.example',
      })

      // Telling a bot it failed is free tuning feedback for the bot.
      expect(status).toBe(201)
      expect(body.wish).toBeNull()

      const after = await payload.count({
        collection: 'wishes',
        where: { invitation: { equals: published.id } },
        overrideAccess: true,
      })
      expect(after.totalDocs).toBe(before.totalDocs)
    })

    it('quarantines a message containing a link rather than rejecting it', async () => {
      const { status, body } = await postWish(published.slug, {
        name: 'Linky',
        message: 'Foto kami di https://example.com/album',
      })
      await track(published.id)

      expect(status).toBe(201)
      // Received, but not on the wall — and the response says so rather than
      // pretending, because the writer can check in one refresh.
      expect(body.pending).toBe(true)
      expect(body.wish).toBeNull()

      const stored = await payload.find({
        collection: 'wishes',
        where: { name: { equals: 'Linky' } },
        depth: 0,
        overrideAccess: true,
      })
      expect(stored.docs[0]?.status).toBe('hidden')
      expect(stored.docs[0]?.hiddenReason).toBe('link')
    })

    it('treats an immediate repeat as a double tap, not a second wish', async () => {
      const message = `Turut berbahagia ${uid()}`

      const first = await postWish(published.slug, { name: 'Doni', message })
      const second = await postWish(published.slug, { name: 'Doni', message })
      await track(published.id)

      expect(second.body.duplicate).toBe(true)
      expect(second.body.wish.id).toBe(first.body.wish.id)

      const stored = await payload.count({
        collection: 'wishes',
        where: { message: { equals: message } },
        overrideAccess: true,
      })
      expect(stored.totalDocs).toBe(1)
    })

    it('refuses a wish once the host has closed submissions', async () => {
      const closed = await payload.create({
        collection: 'invitations',
        data: {
          title: `Wish Closed ${uid()}`,
          data: { state: 'production', pages: [] },
          wishesClosed: true,
        },
        user: owner,
        context: { allowInvitationStateChange: true },
      })
      createdInvitations.push(closed.id)

      const { status, body } = await postWish(closed.slug, {
        name: 'Late',
        message: 'Masih boleh?',
      })

      expect(status).toBe(400)
      expect(body.errors[0].message).toMatch(/ditutup/i)
    })

    it('caps length so a wall cannot be used as storage', async () => {
      const { status } = await postWish(published.slug, {
        name: 'Long',
        message: 'x'.repeat(501),
      })
      expect(status).toBe(400)
    })

    it('trips the rate limiter, which here is a primary control', async () => {
      let last = { status: 201 }
      for (let i = 0; i < 7; i += 1) {
        last = await postWish(published.slug, {
          name: `Flood ${i}`,
          message: `Pesan ${i}`,
        })
      }
      await track(published.id)

      expect(last.status).toBe(429)
    })
  })

  describe('the public list', () => {
    it('returns visible wishes newest first, and nothing else', async () => {
      const { status, body } = await listWishes(published.slug)

      expect(status).toBe(200)
      expect(body.docs.length).toBeGreaterThan(0)

      const names = body.docs.map((w: { name: string }) => w.name)
      // Quarantined by the link guard, so it must not be on the wall.
      expect(names).not.toContain('Linky')

      const times = body.docs.map((w: { createdAt: string }) => Date.parse(w.createdAt))
      expect([...times].sort((a, b) => b - a)).toEqual(times)
    })

    it('leaks no handle on anybody else', async () => {
      const { body } = await listWishes(published.slug)
      const wish = body.docs[0]

      // `verified` says a guest is attached without handing over the id.
      expect(wish).not.toHaveProperty('guest')
      expect(wish).not.toHaveProperty('team')
      expect(wish).not.toHaveProperty('status')
      expect(wish).toHaveProperty('verified')
    })

    it('pages, and clamps a caller asking for the whole table', async () => {
      const { body } = await listWishes(published.slug, '?limit=999')

      expect(body.limit).toBe(30)
      expect(body.page).toBe(1)
      expect(body).toHaveProperty('hasNextPage')
    })

    it('reports whether submissions are closed, so the form can say so', async () => {
      const { body } = await listWishes(published.slug)
      expect(body.closed).toBe(false)
    })

    it('404s an unpublished invitation', async () => {
      const { status } = await listWishes(draft.slug)
      expect(status).toBe(404)
    })
  })

  describe('moderation', () => {
    it('lets the host hide a wish, which removes it from the public list', async () => {
      const posted = await postWish(published.slug, {
        name: 'Hideable',
        message: `Ucapan ${uid()}`,
      })
      await track(published.id)
      const id = posted.body.wish.id

      await payload.update({
        collection: 'wishes',
        id,
        data: { status: 'hidden' },
        user: owner,
        overrideAccess: false,
      })

      const { body } = await listWishes(published.slug)
      expect(body.docs.map((w: { id: number }) => w.id)).not.toContain(id)

      const stored = await payload.findByID({
        collection: 'wishes',
        id,
        depth: 0,
        overrideAccess: true,
      })
      // "Who took this down" has to be answerable.
      expect(stored.hiddenReason).toBe('host')
      expect(stored.hiddenAt).toBeTruthy()
    })

    it('lets the host put it back', async () => {
      const posted = await postWish(published.slug, {
        name: 'Restorable',
        message: `Ucapan ${uid()}`,
      })
      await track(published.id)
      const id = posted.body.wish.id

      await payload.update({
        collection: 'wishes',
        id,
        data: { status: 'hidden' },
        user: owner,
        overrideAccess: false,
      })
      const restored = await payload.update({
        collection: 'wishes',
        id,
        data: { status: 'visible' },
        user: owner,
        overrideAccess: false,
      })

      expect(restored.hiddenAt).toBeFalsy()
      expect(restored.hiddenReason).toBeFalsy()
    })

    it('does NOT let the host rewrite the words', async () => {
      const posted = await postWish(published.slug, {
        name: 'Original',
        message: 'Kata-kata asli',
      })
      await track(published.id)
      const id = posted.body.wish.id

      const updated = await payload.update({
        collection: 'wishes',
        id,
        data: { name: 'Forged', message: 'Kata-kata palsu' },
        user: owner,
        overrideAccess: false,
      })

      // Field access silently drops both. A page owner editing somebody else's
      // words while keeping their name on them is a forgery tool.
      expect(updated.name).toBe('Original')
      expect(updated.message).toBe('Kata-kata asli')
    })

    it("does not show one team's wishes to another", async () => {
      const seen = await payload.find({
        collection: 'wishes',
        where: { invitation: { equals: published.id } },
        user: stranger,
        overrideAccess: false,
      })
      expect(seen.docs).toHaveLength(0)
    })

    it('refuses an unauthenticated read of the collection', async () => {
      await expect(
        payload.find({ collection: 'wishes', overrideAccess: false }),
      ).rejects.toThrow(/not allowed/i)
    })

    it('refuses a direct create — every submission goes through the endpoint', async () => {
      await expect(
        payload.create({
          collection: 'wishes',
          data: { invitation: published.id, name: 'Backdoor', message: 'Hi' },
          user: owner,
          overrideAccess: false,
        }),
      ).rejects.toThrow(/not allowed/i)
    })
  })

  describe('deleting an invitation', () => {
    it('removes its wishes, and does not itself fail', async () => {
      const doomed = await payload.create({
        collection: 'invitations',
        data: { title: `Wish Doomed ${uid()}`, data: { state: 'production', pages: [] } },
        user: owner,
        context: { allowInvitationStateChange: true },
      })

      await postWish(doomed.slug, { name: 'Doomed', message: 'Sampai jumpa' })

      // The `ON DELETE SET NULL` trap again: a required `invitation` would make
      // this throw a raw Postgres error instead.
      await expect(
        payload.delete({ collection: 'invitations', id: doomed.id, overrideAccess: true }),
      ).resolves.toBeTruthy()

      const orphans = await payload.count({
        collection: 'wishes',
        where: { invitation: { equals: doomed.id } },
        overrideAccess: true,
      })
      // Not merely detached: gone. An orphan is public text by a third party with
      // nothing left pointing at it.
      expect(orphans.totalDocs).toBe(0)
    })
  })
})
