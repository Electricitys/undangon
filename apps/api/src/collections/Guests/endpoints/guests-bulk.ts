import type { Invitation } from '@/payload-types'
import type { PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import { authNormalize } from '@/utils/user-normalize'
import { isAdmin, userCanManageContent } from '@/utils/content-access'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { relId } from '@/utils/rel-id'

const bodySchema = z.object({
  invitationId: z.union([z.string(), z.number()]),
  guests: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        salutation: z.string().trim().max(40).optional(),
        phone: z.string().trim().max(40).optional(),
        email: z.string().trim().max(200).optional(),
        group: z.string().trim().max(80).optional(),
        seats: z.number().int().min(1).max(50).optional(),
      }),
    )
    .min(1)
    // Bounded because this arrives from a paste box. A list longer than this is a
    // spreadsheet import, which is a different feature with different ergonomics.
    .max(500),
})

/**
 * `POST /invitations/guests/bulk` — the paste-a-list import.
 *
 * Exists for one reason: **the quota is checked once.** Creating 200 guests one
 * REST call at a time would resolve entitlements and run a `COUNT(*)` per guest,
 * and — worse — would stop halfway when it hit the cap, leaving the host with a
 * partially imported list and no clear idea which names made it. Here the whole
 * batch is measured against the remaining allowance up front and refused as a
 * unit, so the answer is always "all of them" or "none of them, and here is why".
 *
 * Individual creates still run every collection hook (team derivation, code
 * assignment); only the per-row quota check is skipped, because this handler has
 * already done it for the batch.
 */
export const GuestsBulkHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const body = bodySchema.parse(await req.json?.())
    const invitationId = Number(body.invitationId)

    const invitation = (await req.payload
      .findByID({
        collection: 'invitations',
        id: invitationId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as Invitation | null

    if (!invitation) return notFound()

    const allowed = await userCanManageContent(req.payload, invitation, user, req)
    if (!allowed) return notFound()

    const teamId = relId(invitation.team)
    const entitlements = await resolveTeamEntitlements(req.payload, teamId, req)

    // Admins import on a customer's behalf without being held to that customer's
    // plan — the same exemption every quota hook makes.
    if (!isAdmin(user.roles) && entitlements.maxGuests != null) {
      if (entitlements.maxGuests === 0) {
        return badRequest(
          `Your ${entitlements.planName} plan does not include a saved guest list. ` +
            'You can still send personalised invitations one guest at a time from the ' +
            'composer, with no limit.',
        )
      }

      const { totalDocs } = await req.payload.count({
        collection: 'guests',
        where: { invitation: { equals: invitationId } },
        req,
      })

      const remaining = entitlements.maxGuests - totalDocs
      if (body.guests.length > remaining) {
        return badRequest(
          `Your ${entitlements.planName} plan allows ${entitlements.maxGuests} guests per ` +
            `invitation. This list has ${totalDocs}, so there is room for ` +
            `${Math.max(0, remaining)} more — you tried to add ${body.guests.length}.`,
        )
      }
    }

    const created: { id: number; name: string; code: string }[] = []

    for (const guest of body.guests) {
      const doc = await req.payload.create({
        collection: 'guests',
        data: { ...guest, invitation: invitationId },
        overrideAccess: true,
        req,
        // Already measured above, for the batch as a whole.
        context: { skipQuotaEnforcement: true },
      })
      created.push({ id: doc.id as number, name: doc.name, code: doc.code as string })
    }

    return Response.json({ created: created.length, guests: created }, { status: 201 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    req.payload.logger.error({ err }, 'Failed to bulk-create guests')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
