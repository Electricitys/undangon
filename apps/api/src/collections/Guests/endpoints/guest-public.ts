import type { Guest, Invitation } from '@/payload-types'
import { type PayloadHandler, type PayloadRequest } from 'payload'
import z, { ZodError } from 'zod'
import { notFound } from '@/utils/endpoint-responses'
import { isInvitationPublished } from '@/utils/public-doc-handler'
import { clientKey, rateLimit, tooManyRequests } from '@/utils/rate-limit'
import { relId } from '@/utils/rel-id'
import { GUEST_SETTABLE_RSVP_STATUSES } from '../code'

/**
 * The two endpoints an anonymous guest reaches, holding nothing but their link.
 *
 * They follow the same rules as `createPublicDocHandler`, and for the same
 * reasons: `overrideAccess: true` with the published check standing in *as* the
 * access rule, a hand-written whitelist on the way out, and a uniform 404 for
 * every kind of miss — unknown code, wrong invitation, unpublished page — so the
 * response never confirms that a code exists.
 *
 * The security boundary is the code itself (~59 bits, see `../code.ts`), not the
 * rate limiter. Whoever holds a guest's link can read that guest's name and
 * answer on their behalf; that is the deal, it is what makes RSVP work without a
 * login, and it is stated on the public security page.
 */

const params = z.object({
  slug: z.string().min(1).max(200),
  code: z.string().min(4).max(64),
})

const codeOnly = params.pick({ code: true })

const rsvpBody = z.object({
  status: z.enum(GUEST_SETTABLE_RSVP_STATUSES),
  partySize: z.number().int().min(0).max(100).optional(),
  message: z.string().trim().max(500).optional(),
})

/** A page view is cheap and legitimate to repeat; a write is neither. */
const VIEW_LIMIT = { limit: 60, windowMs: 60_000 }
const RSVP_LIMIT = { limit: 10, windowMs: 60_000 }

/**
 * Do not re-stamp `openedAt` on every image reload or back-button press. Five
 * minutes is long enough that one sitting counts once, short enough that a guest
 * returning the next day still registers.
 */
const OPEN_THROTTLE_MS = 5 * 60_000

const findGuestByCode = async (
  req: PayloadRequest,
  code: string,
): Promise<Guest | null> => {
  const found = await req.payload.find({
    collection: 'guests',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (found.docs[0] as Guest | undefined) ?? null
}

/**
 * The guest's invitation, but only if it is actually live.
 *
 * `slug` is optional because the RSVP endpoint is reached without one. When it is
 * given it must match: otherwise appending someone else's `?to=` code to *your*
 * invitation would render their name on your page. Codes are globally unique so
 * this is belt-and-braces rather than a hole being closed, but a personalised
 * page showing the wrong person's name is a bad enough failure to check for.
 */
const liveInvitation = async (
  req: PayloadRequest,
  guest: Guest,
  slug?: string,
): Promise<Invitation | null> => {
  const invitationId = relId(guest.invitation)
  if (!invitationId) return null

  const invitation = await req.payload
    .findByID({
      collection: 'invitations',
      id: invitationId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)

  if (!invitation) return null
  if (slug && invitation.slug !== slug) return null
  if (!isInvitationPublished(invitation as unknown as Record<string, unknown>)) return null

  return invitation as Invitation
}

/**
 * What an anonymous caller may see about a guest.
 *
 * Whitelisted by hand, the same discipline as the public document handler:
 * `phone`, `email`, `team`, `group` and the delivery bookkeeping stay server-side.
 * A leaked link should expose the one person it was addressed to, and only what
 * that person already knows about themselves.
 */
const publicGuest = (guest: Guest) => ({
  code: guest.code,
  name: guest.name,
  salutation: guest.salutation ?? null,
  seats: guest.seats ?? 1,
  rsvp: {
    status: guest.rsvp?.status ?? 'pending',
    partySize: guest.rsvp?.partySize ?? null,
    message: guest.rsvp?.message ?? null,
    respondedAt: guest.rsvp?.respondedAt ?? null,
  },
})

export type PublicGuest = ReturnType<typeof publicGuest>

/**
 * `GET /invitations/public/:slug/guest/:code` — the personalised half of a
 * published page.
 *
 * Mounted **above** `/public/:slug` in the collection config: Payload matches
 * endpoints in declaration order, and a route that greedily matched first would
 * swallow this one.
 */
export const GuestPublicHandler: PayloadHandler = async (req) => {
  const limited = rateLimit(`guest-view:${clientKey(req)}`, VIEW_LIMIT)
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  try {
    const { slug, code } = params.parse(req.routeParams)

    const guest = await findGuestByCode(req, code)
    if (!guest) return notFound()

    const invitation = await liveInvitation(req, guest, slug)
    if (!invitation) return notFound()

    await recordOpen(req, guest)

    return Response.json(publicGuest(guest))
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    req.payload.logger.error({ err }, 'Failed to resolve a public guest')
    return notFound()
  }
}

/**
 * Best effort, and deliberately not awaited for correctness: a guest must see
 * their invitation even if the bookkeeping write fails. Throttled so a page with
 * twenty images does not produce twenty updates.
 */
const recordOpen = async (req: PayloadRequest, guest: Guest): Promise<void> => {
  const last = guest.openedAt ? new Date(guest.openedAt).getTime() : 0
  if (Date.now() - last < OPEN_THROTTLE_MS) return

  try {
    await req.payload.update({
      collection: 'guests',
      id: guest.id,
      data: {
        openedAt: new Date().toISOString(),
        openCount: (guest.openCount ?? 0) + 1,
      },
      overrideAccess: true,
      req,
      context: { skipQuotaEnforcement: true },
    })
  } catch (err) {
    req.payload.logger.warn({ err, guestId: guest.id }, 'Could not record a guest open')
  }
}

/**
 * `POST /invitations/rsvp/:code` — the first anonymous **write** in this system.
 *
 * Idempotent in the sense that matters: answering twice replaces the answer
 * rather than accumulating, because a guest changing their mind is ordinary and
 * a duplicate submission from a flaky phone connection must not read as an error.
 */
export const GuestRsvpHandler: PayloadHandler = async (req) => {
  const limited = rateLimit(`rsvp:${clientKey(req)}`, RSVP_LIMIT)
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  try {
    const { code } = codeOnly.parse(req.routeParams)
    const body = rsvpBody.parse(await req.json?.())

    const guest = await findGuestByCode(req, code)
    if (!guest) return notFound()

    const invitation = await liveInvitation(req, guest)
    if (!invitation) return notFound()

    const seats = guest.seats ?? 1

    // Clamped rather than rejected. The party size arrives from a number input on
    // a phone, and refusing the whole RSVP because someone typed 4 when they were
    // allotted 2 loses the answer that actually matters — that they are coming.
    const partySize =
      body.status === 'not_attending'
        ? 0
        : Math.min(body.partySize ?? seats, seats)

    const updated = await req.payload.update({
      collection: 'guests',
      id: guest.id,
      data: {
        rsvp: {
          status: body.status,
          partySize,
          message: body.message ?? guest.rsvp?.message ?? null,
          respondedAt: new Date().toISOString(),
        },
      },
      overrideAccess: true,
      req,
      // The guest is not creating a row, and the host's plan limit has nothing to
      // say about somebody answering an invitation they were already sent.
      context: { skipQuotaEnforcement: true },
    })

    return Response.json(publicGuest(updated as Guest))
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    req.payload.logger.error({ err }, 'Failed to record an RSVP')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
