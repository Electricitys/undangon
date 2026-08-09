import type { Invitation, Wish } from '@/payload-types'
import { type PayloadHandler, type PayloadRequest } from 'payload'
import z, { ZodError } from 'zod'
import { badRequest, notFound } from '@/utils/endpoint-responses'
import { isInvitationPublished } from '@/utils/public-doc-handler'
import { clientKey, rateLimit, tooManyRequests } from '@/utils/rate-limit'
import { relId } from '@/utils/rel-id'
import { containsLink, WISH_SETTABLE_ATTENDANCE } from '../statuses'

/**
 * The public wishes wall — *Ucapan & Doa*.
 *
 * ## This is the first anonymous write with no capability behind it
 *
 * Every other anonymous route in this system is reached by an unguessable code:
 * `guests.code` for RSVP, `invitations.checkinCode` for the door. Guessing one is
 * not a practical attack, so the rate limiter there is a backstop against somebody
 * *already holding* a real link.
 *
 * Here the address is the invitation URL itself, which is meant to be shared. So
 * the limiter stops being a backstop and becomes a primary control, and it is a
 * weak one — per-process, reset on deploy (see `utils/rate-limit.ts`). That is why
 * this handler carries four more guards rather than leaning on it, and why
 * `/security` now says so in as many words.
 *
 * ## The guards, and why each behaves the way it does
 *
 * - **Honeypot** — a filled hidden field answers **201 with nothing stored**.
 *   Telling a bot it failed is free tuning feedback; telling it that it succeeded
 *   costs it a retry it will never make.
 * - **Links** — stored `hidden`, not rejected. Rejecting loses the real person who
 *   pasted their Instagram; publishing makes the wall worth spamming. Hiding costs
 *   the host one tap and costs the spammer the entire point.
 * - **Duplicates** — the same message within a few minutes returns the row that
 *   already exists. A double-tap on a phone with two bars is not two wishes.
 * - **Cap** — a ceiling per invitation. An abuse limit applied to everyone, *not*
 *   a plan limit: wishes are free, and a paywall dressed as a safety control is
 *   the kind of thing this codebase has a standing rule against.
 */

const params = z.object({ slug: z.string().min(1).max(200) })

const wishBody = z.object({
  name: z.string().trim().min(1).max(60),
  message: z.string().trim().min(1).max(500),
  attendance: z.enum(WISH_SETTABLE_ATTENDANCE).optional(),
  /** The `?to=` code, when the writer opened a personalised link. Optional. */
  to: z.string().trim().max(64).optional(),
  /**
   * The honeypot. Named for what it looks like to a bot filling every field it
   * finds, not for what it is — a field called `honeypot` would be skipped.
   */
  website: z.string().max(200).optional(),
})

/** Reading a wall is cheap and repeated; writing to one is neither. */
const LIST_LIMIT = { limit: 60, windowMs: 60_000 }
const POST_LIMIT = { limit: 5, windowMs: 10 * 60_000 }

const MAX_LIMIT = 30
const DEFAULT_LIMIT = 10

/** Beyond this, an invitation stops accepting wishes. Abuse ceiling, not a plan. */
const MAX_WISHES_PER_INVITATION = 1000

/** A repeat of the same text inside this window is treated as a double tap. */
const DUPLICATE_WINDOW_MS = 5 * 60_000

const liveInvitation = async (
  req: PayloadRequest,
  slug: string,
): Promise<Invitation | null> => {
  const found = await req.payload.find({
    collection: 'invitations',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const invitation = found.docs[0] as Invitation | undefined
  if (!invitation) return null
  if (!isInvitationPublished(invitation as unknown as Record<string, unknown>)) {
    return null
  }
  return invitation
}

/**
 * What an anonymous reader may see of a wish.
 *
 * Whitelisted by hand, like every other public projection here. `guest` never
 * appears — the id would be a handle on somebody else's guest row — but whether
 * one is attached does, as `verified`, so a designer can badge "tamu undangan"
 * without the id leaking. `team`, `status`, `hiddenBy` and the timestamps stay
 * server-side.
 */
const publicWish = (wish: Wish) => ({
  id: wish.id,
  name: wish.name,
  message: wish.message,
  attendance: wish.attendance ?? 'unknown',
  verified: Boolean(relId(wish.guest)),
  createdAt: wish.createdAt,
})

export type PublicWish = ReturnType<typeof publicWish>

/**
 * `GET /invitations/public/:slug/wishes` — the wall, newest first.
 *
 * Paged rather than whole: an invitation stays up for years and a popular one
 * accumulates hundreds of messages, which is not something to ship to every
 * visitor on a phone at a venue. Clamping follows `templates-marketplace.ts`.
 */
export const WishesListHandler: PayloadHandler = async (req) => {
  const limited = rateLimit(`wish-list:${clientKey(req)}`, LIST_LIMIT)
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  try {
    const { slug } = params.parse(req.routeParams)

    const invitation = await liveInvitation(req, slug)
    if (!invitation) return notFound()

    const search = new URL(req.url ?? '', 'http://localhost').searchParams
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Number(search.get('limit')) || DEFAULT_LIMIT),
    )
    const page = Math.max(1, Number(search.get('page')) || 1)

    const result = await req.payload.find({
      collection: 'wishes',
      where: {
        and: [
          { invitation: { equals: invitation.id } },
          { status: { equals: 'visible' } },
        ],
      },
      sort: '-createdAt',
      limit,
      page,
      depth: 0,
      // Intentional: the `where` above *is* the access rule, because the caller
      // is anonymous by design.
      overrideAccess: true,
      req,
    })

    return Response.json({
      docs: (result.docs as Wish[]).map(publicWish),
      totalDocs: result.totalDocs,
      totalPages: result.totalPages,
      page: result.page,
      limit,
      hasNextPage: result.hasNextPage,
      closed: Boolean(invitation.wishesClosed),
    })
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    req.payload.logger.error({ err }, 'Failed to list wishes')
    return notFound()
  }
}

/**
 * `POST /invitations/public/:slug/wishes` — leave a wish.
 *
 * Answers 201 for a stored wish, a suppressed duplicate *and* a honeypot trip.
 * Three different outcomes behind one response is deliberate: the only caller who
 * can tell them apart is the one who can see the wall afterwards.
 */
export const WishCreateHandler: PayloadHandler = async (req) => {
  const limited = rateLimit(`wish-post:${clientKey(req)}`, POST_LIMIT)
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  try {
    const { slug } = params.parse(req.routeParams)
    const body = wishBody.parse(await req.json?.())

    const invitation = await liveInvitation(req, slug)
    if (!invitation) return notFound()

    // A bot filling every input it finds. Nothing is stored, and it is told the
    // same thing a real writer is told.
    if (body.website) {
      return Response.json({ ok: true, wish: null }, { status: 201 })
    }

    if (invitation.wishesClosed) {
      return badRequest('Ucapan sudah ditutup untuk undangan ini.')
    }

    const { totalDocs } = await req.payload.count({
      collection: 'wishes',
      where: { invitation: { equals: invitation.id } },
      req,
    })

    if (totalDocs >= MAX_WISHES_PER_INVITATION) {
      return badRequest('Ucapan untuk undangan ini sudah penuh.')
    }

    // A double tap, a flaky connection retried, a refresh: all the same text
    // within a few minutes. Hand back what already exists rather than a second
    // copy under the same name.
    const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString()
    const recent = await req.payload.find({
      collection: 'wishes',
      where: {
        and: [
          { invitation: { equals: invitation.id } },
          { message: { equals: body.message } },
          { name: { equals: body.name } },
          { createdAt: { greater_than: since } },
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })

    const duplicate = recent.docs[0] as Wish | undefined
    if (duplicate) {
      return Response.json(
        { ok: true, wish: publicWish(duplicate), duplicate: true },
        { status: 201 },
      )
    }

    // Attribution only. A wrong or foreign code is simply no attribution — never
    // an error, because the wish itself is perfectly valid without one.
    const guestId = body.to ? await resolveGuest(req, invitation.id, body.to) : null

    const flagged = containsLink(body.message)

    const created = (await req.payload.create({
      collection: 'wishes',
      data: {
        invitation: invitation.id,
        ...(guestId ? { guest: guestId } : {}),
        name: body.name,
        message: body.message,
        attendance: body.attendance ?? 'unknown',
        status: flagged ? 'hidden' : 'visible',
        ...(flagged ? { hiddenReason: 'link' as const } : {}),
      },
      overrideAccess: true,
      req,
    })) as Wish

    return Response.json(
      {
        ok: true,
        // A flagged wish is not returned as visible — the writer is told it was
        // received, and the host decides. Pretending it is on the wall would be a
        // lie the writer could check in one refresh.
        wish: flagged ? null : publicWish(created),
        pending: flagged,
      },
      { status: 201 },
    )
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    req.payload.logger.error({ err }, 'Failed to record a wish')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}

/** The guest a `?to=` code names, but only if they belong to this invitation. */
const resolveGuest = async (
  req: PayloadRequest,
  invitationId: number,
  code: string,
): Promise<number | null> => {
  const found = await req.payload.find({
    collection: 'guests',
    where: { code: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const guest = found.docs[0]
  if (!guest || relId(guest.invitation) !== invitationId) return null
  return guest.id
}
