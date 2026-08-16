import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Block } from '@/payload-types'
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
  type ListingStatus,
} from '../listing'
import { blockSubmissionProblems } from '../listing'
import { closedPaidListingProblem } from '@/marketplace/paid-items'

const paramsSchema = z.object({ id: z.string() })

const bodySchema = z.object({
  status: z.enum(LISTING_STATUSES).optional(),
  /** Designer-editable terms, accepted alongside a submission. */
  model: z.enum(LISTING_MODELS).optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().max(8).optional(),
  /** Admin-only, ignored from anyone else. */
  reviewNote: z.string().max(2000).optional(),
  revenueSharePercent: z.number().int().min(0).max(100).optional(),
})

/**
 * The single writer of `blocks.listing.status`.
 *
 * Deliberately the same handler shape as `template-listing`, with **one extra
 * gate**: a designer role check. Blocks differ from templates in who may author
 * them — anyone can save a block privately, because reusing your own sections
 * across your own invitations is an ordinary editing convenience — so "may I make
 * one" and "may I sell one" come apart here in a way they never did for templates.
 *
 * Both gates must pass to submit: the **role** says this is a designer account,
 * the **plan** (`canSellTemplates`) says their subscription includes selling. A
 * hidden button is a hint; these are the rule.
 */
export const BlockListingHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)
    const body = bodySchema.parse(await req.json?.())

    const block = (await payload.findByID({
      collection: 'blocks',
      id: params.id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Block

    const admin = isAdmin(user.roles)
    const owns = await userCanManageContent(payload, block, user, req)
    if (!owns && !admin) return notFound()

    const current = (block.listing?.status ?? 'none') as ListingStatus
    const listing: Record<string, unknown> = {}

    // --- terms the designer controls -------------------------------------
    if (body.model !== undefined) listing.model = body.model
    if (body.priceCents !== undefined) listing.priceCents = body.priceCents
    if (body.currency !== undefined) listing.currency = body.currency

    // --- terms only an operator controls ---------------------------------
    if (admin) {
      if (body.reviewNote !== undefined) listing.reviewNote = body.reviewNote
      if (body.revenueSharePercent !== undefined) {
        listing.revenueSharePercent = body.revenueSharePercent
      }
    }

    // --- the transition --------------------------------------------------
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
              message:
                'Selling blocks is for designer accounts. Anyone can save blocks for their own use.',
              errors: [
                {
                  message: 'Selling blocks is for designer accounts.',
                  code: 'needs_designer_role',
                },
              ],
            },
            { status: 403 },
          )
        }

        const entitlements = await resolveTeamEntitlements(payload, relId(block.team), req)
        if (!entitlements.canSellTemplates) {
          return Response.json(
            {
              message:
                'Selling in the marketplace needs a plan that allows it. Upgrade from Billing to list this block.',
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
        // Validate against the block as it *will* be, so setting the model and
        // submitting in one call is not rejected for the model it had before.
        const problems = blockSubmissionProblems({
          ...block,
          listing: { ...block.listing, ...listing },
        })
        if (problems.length) {
          return Response.json(
            {
              message: 'This block is not ready to list yet.',
              code: 'listing_incomplete',
              errors: [{ message: problems[0], code: 'listing_incomplete', problems }],
            },
            { status: 400 },
          )
        }
        listing.submittedAt = new Date().toISOString()
        // Clear a stale rejection note so the designer is not shown last round's
        // feedback beside a fresh submission.
        listing.reviewNote = null
      }

      if (body.status === 'listed') {
        listing.listedAt = new Date().toISOString()
        listing.reviewNote = null
      }

      listing.status = body.status
    }

    if (!Object.keys(listing).length) return badRequest('Nothing to change.')

    const merged = { ...block.listing, ...listing }

    // Per-item sales are closed until payouts exist. See the template endpoint —
    // the three copies of this shape must refuse the same requests.
    const closed = closedPaidListingProblem(body.model, merged)
    if (closed) return badRequest(closed)

    // A priced listing with no price is a listing that cannot be bought.
    if (merged.status === 'listed' && isPriced(merged.model) && !merged.priceCents) {
      return badRequest('A listed exclusive block needs a price.')
    }

    const updated = (await payload.update({
      collection: 'blocks',
      id: block.id,
      // Merged, not replaced: `update` on a group would otherwise drop the keys
      // this request did not mention.
      data: { listing: merged },
      overrideAccess: true,
      req,
    })) as Block

    return Response.json({ id: updated.id, listing: updated.listing }, { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()
    payload.logger.error({ err }, 'Failed to update a block listing')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
