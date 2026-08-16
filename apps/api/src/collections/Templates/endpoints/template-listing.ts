import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Template } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { isAdmin, userCanManageContent } from '@/utils/content-access'
import { relId } from '@/utils/rel-id'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import {
  canTransitionListing,
  isPriced,
  LISTING_MODELS,
  LISTING_STATUSES,
  listingSubmissionProblems,
  type ListingStatus,
} from '../listing'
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
 * The single writer of `listing.status`.
 *
 * Exists for the same reason `/templates/publish/:id` does: the field is
 * admin-only so it cannot be set from a plain document PATCH, which means a
 * designer needs *some* authorized path to submit their own work — and that path
 * has to know which transitions are legitimate for whom. Encoding that here keeps
 * "who may approve a listing" in one readable place instead of spread across a
 * field access function and a UI.
 *
 * A submission is validated for completeness before it enters review
 * (`listingSubmissionProblems`), because a reviewer opening an empty listing has
 * learned nothing and the designer finds out days later.
 */
export const TemplateListingHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)
    const body = bodySchema.parse(await req.json?.())

    const template = (await payload.findByID({
      collection: 'templates',
      id: params.id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Template

    const admin = isAdmin(user.roles)
    // Membership of the owning team — the same check the editor save endpoints use.
    const owns = await userCanManageContent(payload, template, user, req)
    if (!owns && !admin) return notFound()

    const current = (template.listing?.status ?? 'none') as ListingStatus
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
        // The plan has to allow selling. Enforced here, not just on the button that
        // sends this request: `plan.features.canSellTemplates` is a paid entitlement,
        // and a disabled button is a hint while a check is a rule — the same reason
        // `/templates` has a `requireRole` guard and not only a hidden nav item.
        const entitlements = await resolveTeamEntitlements(payload, relId(template.team), req)
        if (!entitlements.canSellTemplates) {
          return Response.json(
            {
              message:
                'Selling templates needs a plan that allows it. Upgrade from Billing to list this one.',
              errors: [
                {
                  message: 'Selling templates needs a plan that allows it.',
                  code: 'needs_plan',
                },
              ],
            },
            { status: 402 },
          )
        }
      }

      if (body.status === 'pending') {
        // Validate against the template as it *will* be, so setting the model and
        // submitting in one call is not rejected for the model it had before.
        const problems = listingSubmissionProblems({
          ...template,
          listing: { ...template.listing, ...listing },
        })
        if (problems.length) {
          return Response.json(
            {
              message: 'This template is not ready to list yet.',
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

    if (!Object.keys(listing).length) {
      return badRequest('Nothing to change.')
    }

    const merged = { ...template.listing, ...listing }

    // Per-item sales are closed until payouts exist. Checked here rather than
    // beside the terms assignment so it sees the listing as it *will* be —
    // which is what lets a legacy exclusive row still be converted or taken
    // down while the flag is off.
    const closed = closedPaidListingProblem(body.model, merged)
    if (closed) return badRequest(closed)

    // A priced listing with no price is a listing that cannot be bought.
    if (merged.status === 'listed' && isPriced(merged.model) && !merged.priceCents) {
      return badRequest('A listed exclusive template needs a price.')
    }

    const updated = (await payload.update({
      collection: 'templates',
      id: template.id,
      // Merged, not replaced: `update` on a group would otherwise drop the keys
      // this request did not mention.
      data: { listing: merged },
      overrideAccess: true,
      req,
    })) as Template

    return Response.json({ id: updated.id, listing: updated.listing }, { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()
    payload.logger.error({ err }, 'Failed to update a template listing')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
