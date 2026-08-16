import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Block, BlockPack } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { isAdmin, isDesigner, userCanManageContent } from '@/utils/content-access'
import { relId } from '@/utils/rel-id'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import {
  canTransitionListing,
  isPriced,
  LISTING_MODELS,
  LISTING_STATUSES,
  packSubmissionProblems,
  type ListingStatus,
} from '../listing'
import { closedPaidListingProblem } from '@/marketplace/paid-items'

const paramsSchema = z.object({ id: z.string() })

const bodySchema = z.object({
  status: z.enum(LISTING_STATUSES).optional(),
  model: z.enum(LISTING_MODELS).optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().max(8).optional(),
  reviewNote: z.string().max(2000).optional(),
  revenueSharePercent: z.number().int().min(0).max(100).optional(),
})

/**
 * The single writer of `block-packs.listing.status`.
 *
 * The same handler as blocks and templates, with one extra load: the members
 * have to be read before a submission can be validated, because two of a pack's
 * completeness rules are about the *set* rather than the row — that every member
 * belongs to the seller, and that the bundle is not dearer than its parts.
 */
export const BlockPackListingHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)
    const body = bodySchema.parse(await req.json?.())

    const pack = (await payload.findByID({
      collection: 'block-packs',
      id: params.id,
      // Depth 1 populates `blocks`, which the submission validator needs.
      depth: 1,
      overrideAccess: true,
      req,
    })) as BlockPack

    const admin = isAdmin(user.roles)
    const owns = await userCanManageContent(payload, pack, user, req)
    if (!owns && !admin) return notFound()

    const current = (pack.listing?.status ?? 'none') as ListingStatus
    const listing: Record<string, unknown> = {}

    if (body.model !== undefined) listing.model = body.model
    if (body.priceCents !== undefined) listing.priceCents = body.priceCents
    if (body.currency !== undefined) listing.currency = body.currency

    if (admin) {
      if (body.reviewNote !== undefined) listing.reviewNote = body.reviewNote
      if (body.revenueSharePercent !== undefined) {
        listing.revenueSharePercent = body.revenueSharePercent
      }
    }

    if (body.status !== undefined && body.status !== current) {
      if (!canTransitionListing(current, body.status, admin)) {
        return badRequest(
          `A listing cannot go from ${current} to ${body.status}${
            admin ? '' : ' — that is an operator decision'
          }.`,
        )
      }

      if (body.status === 'pending' && !admin) {
        if (!isDesigner(user.roles)) {
          return Response.json(
            {
              message: 'Selling packs is for designer accounts.',
              errors: [
                {
                  message: 'Selling packs is for designer accounts.',
                  code: 'needs_designer_role',
                },
              ],
            },
            { status: 403 },
          )
        }

        const entitlements = await resolveTeamEntitlements(payload, relId(pack.team), req)
        if (!entitlements.canSellTemplates) {
          return Response.json(
            {
              message:
                'Selling in the marketplace needs a plan that allows it. Upgrade from Billing to list this pack.',
              errors: [
                {
                  message: 'Selling in the marketplace needs a plan that allows it.',
                  code: 'needs_plan',
                },
              ],
            },
            { status: 402 },
          )
        }
      }

      if (body.status === 'pending') {
        const members = (pack.blocks ?? []).filter(
          (block): block is Block => typeof block === 'object' && block !== null,
        )
        const problems = packSubmissionProblems(
          { ...pack, listing: { ...pack.listing, ...listing } },
          members,
        )
        if (problems.length) {
          return Response.json(
            {
              message: 'This pack is not ready to list yet.',
              code: 'listing_incomplete',
              errors: [{ message: problems[0], code: 'listing_incomplete', problems }],
            },
            { status: 400 },
          )
        }
        listing.submittedAt = new Date().toISOString()
        listing.reviewNote = null
      }

      if (body.status === 'listed') {
        listing.listedAt = new Date().toISOString()
        listing.reviewNote = null
      }

      listing.status = body.status
    }

    if (!Object.keys(listing).length) return badRequest('Nothing to change.')

    const merged = { ...pack.listing, ...listing }

    // Per-item sales are closed until payouts exist. See the template endpoint —
    // the three copies of this shape must refuse the same requests.
    const closed = closedPaidListingProblem(body.model, merged)
    if (closed) return badRequest(closed)

    if (merged.status === 'listed' && isPriced(merged.model) && !merged.priceCents) {
      return badRequest('A listed exclusive pack needs a price.')
    }

    const updated = (await payload.update({
      collection: 'block-packs',
      id: pack.id,
      data: { listing: merged },
      overrideAccess: true,
      req,
    })) as BlockPack

    return Response.json({ id: updated.id, listing: updated.listing }, { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()
    payload.logger.error({ err }, 'Failed to update a block pack listing')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
