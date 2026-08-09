import type { Guest, Invitation } from '@/payload-types'
import type { PayloadHandler, PayloadRequest } from 'payload'
import z, { ZodError } from 'zod'
import { generateJoinCode } from '@/collections/Teams/join-code'
import { authNormalize } from '@/utils/user-normalize'
import { userCanManageContent } from '@/utils/content-access'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { clientKey, rateLimit, tooManyRequests } from '@/utils/rate-limit'
import { relId } from '@/utils/rel-id'

/**
 * QR check-in at the door.
 *
 * ## Why the usher holds a link, not an account
 *
 * The people scanning at a wedding are not the customer. They are two relatives
 * and a friend, working for three hours, on their own phones. Making each of them
 * sign up would mean adding them to the team — which consumes a **paid seat** and
 * gives them write access to the invitation's design. So the door runs on an
 * unguessable per-invitation code, exactly like `teams.joinCode`: the host mints
 * one, shares it in the group chat, and rotates it afterwards to revoke.
 *
 * ## When the entitlement is checked
 *
 * At **mint time only**. A plan that lapses on the morning of the event must not
 * take the check-in desk down with it — that is a failure the customer cannot
 * recover from while standing in a venue, and it is the same reasoning that stops
 * a lapsed team from having its members removed. Revocation is explicit: rotate
 * the code, or clear it.
 */

const idParams = z.object({ id: z.string() })
const codeParams = z.object({ code: z.string().min(4).max(64) })

const scanBody = z.object({
  guestCode: z.string().min(4).max(64),
  /** How many of the party actually walked in. Defaults to the guest's allotment. */
  count: z.number().int().min(0).max(100).optional(),
})

/** Generous: a busy door is many scans a minute from one phone on one network. */
const SCAN_LIMIT = { limit: 120, windowMs: 60_000 }

const CHECKIN_CODE_LENGTH = 16

const findByCheckinCode = async (
  req: PayloadRequest,
  code: string,
): Promise<Invitation | null> => {
  const found = await req.payload.find({
    collection: 'invitations',
    where: { checkinCode: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (found.docs[0] as Invitation | undefined) ?? null
}

/**
 * `POST /invitations/:id/checkin-code` — mint or rotate the usher link.
 *
 * Rotating is how you revoke: the old code stops resolving the moment a new one
 * is written, so a relative who still has the group-chat message from last month
 * cannot walk into next month's event.
 */
export const CheckinCodeHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const { id } = idParams.parse(req.routeParams)

    const invitation = (await req.payload
      .findByID({
        collection: 'invitations',
        id: Number(id),
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as Invitation | null

    if (!invitation) return notFound()

    const allowed = await userCanManageContent(req.payload, invitation, user, req)
    if (!allowed) return notFound()

    const entitlements = await resolveTeamEntitlements(
      req.payload,
      relId(invitation.team),
      req,
    )

    if (!entitlements.guestCheckin) {
      return badRequest(
        `QR check-in is not included in your ${entitlements.planName} plan. ` +
          'Upgrade your plan from Billing to enable it.',
      )
    }

    const updated = await req.payload.update({
      collection: 'invitations',
      id: invitation.id,
      data: { checkinCode: generateJoinCode(CHECKIN_CODE_LENGTH) },
      overrideAccess: true,
      req,
      // Publishing state is pinned by `invitationStateBeforeChange` and is none of
      // this endpoint's business; the quota hooks only count creates. Neither
      // needs an escape hatch here — this is a plain field write.
    })

    return Response.json({ checkinCode: updated.checkinCode })
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    req.payload.logger.error({ err }, 'Failed to mint a check-in code')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}

/**
 * `GET /invitations/checkin/:code` — what the scanner page loads.
 *
 * Returns the event name and running totals so an usher can see progress, and
 * nothing else: no guest list, because a leaked door code should not hand over
 * three hundred names and phone numbers. Individual guests are revealed one at a
 * time, and only in exchange for that guest's own code.
 */
export const CheckinSessionHandler: PayloadHandler = async (req) => {
  try {
    const { code } = codeParams.parse(req.routeParams)

    const invitation = await findByCheckinCode(req, code)
    if (!invitation) return notFound()

    const [total, arrived] = await Promise.all([
      req.payload.count({
        collection: 'guests',
        where: { invitation: { equals: invitation.id } },
        req,
      }),
      req.payload.count({
        collection: 'guests',
        where: {
          and: [
            { invitation: { equals: invitation.id } },
            { 'checkin.checkedInAt': { exists: true } },
          ],
        },
        req,
      }),
    ])

    return Response.json({
      invitation: { id: invitation.id, title: invitation.title, slug: invitation.slug },
      guests: { total: total.totalDocs, checkedIn: arrived.totalDocs },
    })
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    req.payload.logger.error({ err }, 'Failed to resolve a check-in session')
    return notFound()
  }
}

/**
 * `POST /invitations/checkin/:code` — record an arrival.
 *
 * **Idempotent, and that is the whole design.** A second scan of the same QR
 * returns the original timestamp with `alreadyCheckedIn: true` rather than an
 * error, because at a door a repeat scan is the normal case — two ushers, a
 * hesitant guest, a phone that did not obviously succeed. Keeping the contract
 * idempotent is also what makes an offline retry queue cheap to add later: the
 * client can replay its whole backlog without reconciling anything.
 */
export const CheckinScanHandler: PayloadHandler = async (req) => {
  const limited = rateLimit(`checkin:${clientKey(req)}`, SCAN_LIMIT)
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  try {
    const { code } = codeParams.parse(req.routeParams)
    const body = scanBody.parse(await req.json?.())

    const invitation = await findByCheckinCode(req, code)
    if (!invitation) return notFound()

    const found = await req.payload.find({
      collection: 'guests',
      where: { code: { equals: body.guestCode } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })

    const guest = found.docs[0] as Guest | undefined

    // A guest from a different event is a 404, not a 403: the usher scanned a QR
    // from last week's wedding, and telling them the code is valid *somewhere*
    // would leak that another event exists.
    if (!guest || relId(guest.invitation) !== invitation.id) return notFound()

    if (guest.checkin?.checkedInAt) {
      return Response.json({
        alreadyCheckedIn: true,
        guest: checkedInGuest(guest),
      })
    }

    const updated = (await req.payload.update({
      collection: 'guests',
      id: guest.id,
      data: {
        checkin: {
          checkedInAt: new Date().toISOString(),
          checkedInCount: body.count ?? guest.rsvp?.partySize ?? guest.seats ?? 1,
          checkedInVia: 'usher-link',
        },
      },
      overrideAccess: true,
      req,
      context: { skipQuotaEnforcement: true },
    })) as Guest

    return Response.json({ alreadyCheckedIn: false, guest: checkedInGuest(updated) })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    req.payload.logger.error({ err }, 'Failed to check a guest in')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}

/**
 * What the door is told about a guest. Enough to greet them and seat them; no
 * phone number, no email — the usher is not the host.
 */
const checkedInGuest = (guest: Guest) => ({
  id: guest.id,
  name: guest.name,
  salutation: guest.salutation ?? null,
  group: guest.group ?? null,
  seats: guest.seats ?? 1,
  rsvpStatus: guest.rsvp?.status ?? 'pending',
  checkedInAt: guest.checkin?.checkedInAt ?? null,
  checkedInCount: guest.checkin?.checkedInCount ?? null,
})
