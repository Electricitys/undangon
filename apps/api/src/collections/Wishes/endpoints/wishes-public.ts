import type { Invitation, Wish } from '@/payload-types'
import { type PayloadHandler, type PayloadRequest, type Where } from 'payload'
import z, { ZodError } from 'zod'
import { badRequest, notFound } from '@/utils/endpoint-responses'
import { isInvitationPublished } from '@/utils/public-doc-handler'
import { clientKey, rateLimit, tooManyRequests } from '@/utils/rate-limit'
import { relId } from '@/utils/rel-id'
import { containsLink, WISH_SETTABLE_ATTENDANCE } from '../statuses'

/**
 * The public wishes wall — *Ucapan & Doa* — and the code-less half of RSVP.
 *
 * ## Two shapes arrive here
 *
 * `POST` accepts a wish (`name` + `message`, optionally `attendance`) **and** a bare
 * attendance declaration (`name` + `attendance`, no message). The second comes from
 * the RSVP block when the reader has no `?to=` code — which is every reader on a free
 * plan, since `maxGuests: 0` means there are no codes to hand out.
 *
 * Both are guarded identically, and neither touches `guests.rsvp`. That boundary is
 * the point of routing the code-less answer here rather than at `/invitations/rsvp/:code`:
 * a countable, caterable number may only be moved by somebody holding a capability.
 * Message-less rows are filtered off the wall by `WishesListHandler` and read only in
 * the host's panel.
 *
 * ## This is the anonymous write with no capability behind it
 *
 * Every *other* anonymous route in this system is reached by an unguessable code:
 * `guests.code` for a guest's own RSVP, `invitations.checkinCode` for the door.
 * Guessing one is not a practical attack, so the rate limiter there is a backstop
 * against somebody *already holding* a real link.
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

/**
 * One endpoint, two body shapes:
 *
 * - `{ name, message, attendance? }` — a wish, from the Wishes block.
 * - `{ name, attendance }` — a code-less attendance declaration, from the RSVP
 *   block when the reader has no `?to=` code.
 *
 * A flat object with `superRefine`, **not** a `z.union`. Two reasons. There is no
 * discriminant to key on — `attendance` is legal in both shapes — and the catch
 * block below echoes `err.issues` straight to the client, where a failed union
 * collapses into a single `invalid_union` issue with the real problems buried in
 * `unionErrors`. The 400 body would stop telling anybody anything.
 */
const wishBody = z
  .object({
    name: z.string().trim().min(1).max(60),
    /**
     * Optional since the RSVP block's code-less mode. A whitespace-only textarea is
     * normalised to "absent" rather than rejected: the rule below is about what the
     * submission *means*, not about how somebody's keyboard behaved.
     */
    message: z.preprocess(
      (value) =>
        typeof value === 'string' && value.trim() === '' ? undefined : value,
      z.string().trim().min(1).max(500).optional(),
    ),
    attendance: z.enum(WISH_SETTABLE_ATTENDANCE).optional(),
    /** The `?to=` code, when the writer opened a personalised link. Optional. */
    to: z.string().trim().max(64).optional(),
    /**
     * The honeypot. Named for what it looks like to a bot filling every field it
     * finds, not for what it is — a field called `honeypot` would be skipped.
     *
     * Note this is validated *before* the honeypot check in the handler runs, so a
     * bot that posts nothing but `website` gets a 400 rather than the friendly fake
     * 201. That was already true (it would have failed on the missing `name`), and
     * it is fine — but do not "fix" it by moving the honeypot check above `parse`,
     * or the honeypot becomes the only validation on the route.
     */
    website: z.string().max(200).optional(),
  })
  .superRefine((body, ctx) => {
    // A submission with neither says nothing at all, and is the one thing that is
    // not a valid row in either shape.
    if (!body.message && !body.attendance) {
      ctx.addIssue({
        code: 'custom',
        path: ['message'],
        message: 'Tulis ucapan atau pilih kehadiran.',
      })
    }
  })

/** Reading a wall is cheap and repeated; writing to one is neither. */
const LIST_LIMIT = { limit: 60, windowMs: 60_000 }
const POST_LIMIT = { limit: 5, windowMs: 10 * 60_000 }

const MAX_LIMIT = 30
const DEFAULT_LIMIT = 10

/**
 * Beyond this, an invitation stops accepting rows. Abuse ceiling, not a plan.
 *
 * Counts attendance declarations too, deliberately: it is a limit on how many rows
 * one invitation can accumulate, and the abuse it guards against does not care which
 * shape it writes.
 */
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
          /**
           * A row with no message is a code-less attendance declaration, not a
           * wish. It belongs in the host's panel and nowhere near the wall — a
           * blank card is not something to render on somebody's wedding page.
           *
           * `exists: true` compiles to `IS NOT NULL`. **Not `not_equals: ''`**,
           * which the Postgres adapter deliberately makes null-tolerant by emitting
           * `(message IS NULL OR message <> '')` — that would *include* every
           * message-less row, the exact opposite of the intent.
           */
          { message: { exists: true } },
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

    // A double tap, a flaky connection retried, a refresh: all the same submission
    // within a few minutes. Hand back what already exists rather than a second
    // copy under the same name.
    const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString()

    /**
     * What counts as "the same submission", per shape.
     *
     * **`{ message: { equals: undefined } }` does not mean "is null".** The Postgres
     * adapter's `sanitizeQueryValue` hands back `undefined` rather than `null`, so
     * the `isNull` branch in `parseParams` never fires and drizzle emits
     * `message = NULL` — which matches nothing, ever. The guard would silently stop
     * working for the message-less shape and every double tap would store a second
     * row. `equals: null` is the spelling that becomes `IS NULL`.
     *
     * With no text to compare, `attendance` is the only thing separating a double
     * tap from a correction — so somebody who taps *Hadir* and then immediately
     * *Tidak Hadir* gets a second row instead of being handed the first one back and
     * having their change swallowed. Updating the first row is not an option:
     * `attendance` is `immutableAfterCreate` by design, because a stored declaration
     * under somebody's name is never rewritten. Two honest rows beat one edited one,
     * and the only reader is the host.
     */
    const sameSubmission: Where[] = body.message
      ? [{ message: { equals: body.message } }]
      : [
          { message: { equals: null } },
          { attendance: { equals: body.attendance } },
        ]

    const recent = await req.payload.find({
      collection: 'wishes',
      where: {
        and: [
          { invitation: { equals: invitation.id } },
          ...sameSubmission,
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

    // Nothing to scan means nothing to quarantine. Dropping an attendance
    // declaration into *Needs review* would give the host a row they can neither
    // read nor judge.
    const flagged = body.message ? containsLink(body.message) : false

    const created = (await req.payload.create({
      collection: 'wishes',
      data: {
        invitation: invitation.id,
        ...(guestId ? { guest: guestId } : {}),
        name: body.name,
        // Omitted rather than passed as `null`, matching the spread style above:
        // an absent field is left out of the insert entirely, so Postgres stores
        // NULL rather than the empty string the wall filter would let through.
        ...(body.message ? { message: body.message } : {}),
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
