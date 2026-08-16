import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Block, BlockPack, Plan, Template } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { getUserTeamIds } from '@/utils/content-access'
import { splitRevenue } from '../statuses'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { findOpenOrder, ORDER_ALREADY_OPEN, orderSummary } from '../open-order'
import { findLiveSubscription } from '@/collections/Subscriptions/live'
import { isListed, isPriced } from '@/marketplace/listing'
import { paidItemsEnabled } from '@/marketplace/paid-items'
import type { StoredListing } from '@/marketplace/listing-fields'
import { planSpaceMismatch } from '@/collections/Plans/features'

/**
 * Why this marketplace item cannot be bought, or `null` if it can.
 *
 * Only a listed, priced item can be. Anything else would produce an order for
 * something the buyer either already has for free or cannot legitimately obtain —
 * and a zero-amount order an operator has to guess at.
 */
const purchaseProblem = (noun: string, listing?: StoredListing | null): string | null => {
  // Per-item sales are closed until payouts exist. First clause on purpose: it is
  // the one that has to hold against a *legacy* row, which is still listed and
  // still priced and would otherwise pass every check below. All three kinds
  // route through here, so this is the whole of the buy-side closure.
  if (!paidItemsEnabled()) {
    return `${noun}s are not sold individually right now — only free ones and those included with a plan.`
  }
  if (!isListed(listing?.status)) return `That ${noun} is not for sale.`
  if (!isPriced(listing?.model)) {
    return `That ${noun} does not need buying — it is free, or included with a plan.`
  }
  if ((listing?.priceCents ?? 0) <= 0) return `That ${noun} has no price set.`
  return null
}

const bodySchema = z.object({
  type: z.enum([
    'subscription',
    'template_purchase',
    'block_purchase',
    'block_pack_purchase',
    'seat_addon',
    'team_create',
  ]),
  planId: z.union([z.string(), z.number()]).optional(),
  templateId: z.union([z.string(), z.number()]).optional(),
  blockId: z.union([z.string(), z.number()]).optional(),
  blockPackId: z.union([z.string(), z.number()]).optional(),
  teamId: z.union([z.string(), z.number()]).optional(),
  // Seat orders only. Bounded because this is a quantity a person types.
  quantity: z.number().int().min(1).max(500).optional(),
  // `team_create` only — the name of the space this order buys.
  teamName: z.string().trim().min(1).max(80).optional(),
  note: z.string().max(500).optional(),
})

/**
 * A customer's request to buy something — the entry point of the manual
 * billing flow.
 *
 * The customer cannot write to `orders` directly (see `access.ts`): the price
 * and the status live on the same row, so a client-authored order is a
 * client-authored price. This endpoint is the narrow gate. It reads the amount
 * off the plan or template, forces `status: 'pending'`, and hands back an order
 * number the customer quotes on their transfer. An admin marking that order
 * paid in `/admin/orders` is what actually provisions anything.
 *
 * **One order in flight per team**, enforced here as a backstop. The upgrade flow
 * checks for an open order *before* offering the form, so in normal use nobody
 * reaches this branch — a customer who already has one is shown their existing
 * order and asked to cancel it or wait, not handed an error. This guard exists
 * for the request that skips that check (a stale tab, a double submit, a script):
 * two open orders mean two order numbers and one bank transfer, and an operator
 * with no way to tell which the money was for.
 */
export const OrderRequestHandler: PayloadHandler = async (req) => {
  const { payload, json, user } = req

  const currentUser = authNormalize(user)?.user
  if (!currentUser) return forbidden()

  try {
    const body = bodySchema.parse(await json?.())

    // Default to the user's personal space, matching `attachTeamBeforeChange`.
    //
    // A `team_create` order is the exception and ignores `teamId` entirely: the
    // team it buys does not exist yet, so the payer *is* the buyer's personal
    // space. Billing it there is not bookkeeping convenience — it is what puts
    // the request under the same "one open order per space" rule as every other
    // purchase, so a customer cannot end up holding two order numbers and making
    // one transfer against them.
    let teamId: number | undefined
    if (body.type === 'team_create' || !body.teamId) {
      teamId = (await ensurePersonalTeam(payload, currentUser.id, req)).id
    } else {
      teamId = Number(body.teamId)
      const memberOf = await getUserTeamIds(req, currentUser.id)
      if (!memberOf.includes(teamId)) return forbidden()
    }

    let amountCents = 0
    let currency = 'IDR'
    let planId: number | undefined
    let templateId: number | undefined
    let blockId: number | undefined
    let blockPackId: number | undefined
    let sellerTeam: number | undefined
    let platformFeeCents = 0
    let sellerNetCents = 0
    let seatQuantity: number | undefined
    let teamName: string | undefined

    if (body.type === 'seat_addon') {
      // Seats extend a subscription rather than granting one, so every guard here
      // is about the *state the team is already in* — which is why this branch
      // reads the team and its live subscription rather than a catalogue row.
      const team = await payload.findByID({
        collection: 'teams',
        id: teamId,
        depth: 0,
        overrideAccess: true,
        req,
      })

      // A personal space is a team of one by construction. Selling it a second
      // seat would sell something that can never be filled.
      if (team.isPersonal) {
        return badRequest('A personal space is always one seat. Create a team to add people.')
      }

      // Buying commits the team to a transfer, so it is the owner's decision —
      // and `teams.owner` is the only role with write power (see Teams.access.ts),
      // not `members[].role`, which nothing reads.
      if (relId(team.owner) !== currentUser.id) {
        return forbidden()
      }

      const live = await findLiveSubscription(payload, teamId, req)
      if (!live) {
        return badRequest(
          'Seats are added to a paid plan. Upgrade the space first, then buy seats for it.',
        )
      }

      const plan = (await payload
        .findByID({ collection: 'plans', id: relId(live.plan) as number, depth: 0, overrideAccess: true, req })
        .catch(() => null)) as Plan | null

      // An empty seat price is the flag: it is how the single-seat tiers opt out
      // of seat purchasing without a second boolean to keep in step.
      if (!plan?.seatPriceCents) {
        return badRequest('This plan does not sell extra seats.')
      }

      const quantity = body.quantity ?? 0
      if (quantity < 1) return badRequest('Choose how many seats to add.')

      planId = plan.id
      amountCents = plan.seatPriceCents * quantity
      currency = plan.currency ?? 'IDR'
      seatQuantity = quantity
    } else if (body.type === 'team_create') {
      // Buying the space *is* creating it. Nothing here writes a team — this only
      // records what was asked for; `provisionTeam` creates it when the transfer
      // is confirmed, which is what makes "you cannot have a shared team you have
      // not paid for" true rather than merely displayed.
      const name = body.teamName?.trim()
      if (!name) return badRequest('Give the team a name.')

      if (!body.planId) return badRequest('Choose a plan for the team.')
      const plan = (await payload.findByID({
        collection: 'plans',
        id: Number(body.planId),
        depth: 0,
        overrideAccess: true,
        req,
      })) as Plan

      if (!plan.isActive) return badRequest('That plan is not available.')

      // An individual plan would produce a "shared" space with room for exactly
      // the owner — something to pay for that cannot do the one thing it is for.
      // The space being bought is shared by construction, hence the literal.
      const mismatch = planSpaceMismatch(plan, false)
      if (mismatch) return badRequest(mismatch)

      planId = plan.id
      amountCents = plan.priceCents ?? 0
      currency = plan.currency ?? 'IDR'
      teamName = name
    } else if (body.type === 'subscription') {
      if (!body.planId) return badRequest('A plan is required.')
      const plan = (await payload.findByID({
        collection: 'plans',
        id: Number(body.planId),
        depth: 0,
        overrideAccess: true,
        req,
      })) as Plan

      if (!plan.isActive) return badRequest('That plan is not available.')

      // The only reason this branch reads the team at all. A personal space is
      // one member by construction, so a team plan bought there buys seats that
      // can never be filled; a shared team on an individual plan is a space
      // nobody else can be given. Checked before the open-order guard below, so
      // a customer asking for the wrong plan is told *that* rather than being
      // handed a 409 about an unrelated order.
      const space = await payload.findByID({
        collection: 'teams',
        id: teamId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      const mismatch = planSpaceMismatch(plan, Boolean(space.isPersonal))
      if (mismatch) return badRequest(mismatch)

      planId = plan.id
      amountCents = plan.priceCents ?? 0
      currency = plan.currency ?? 'IDR'
    } else {
      // The three marketplace kinds. Identical transactions over different
      // tables: read the item, refuse anything that is not listed-and-priced,
      // freeze the split. The lookup table keeps the shared shape shared while
      // leaving each kind's own id column an explicit assignment, which is what
      // an operator reading the resulting order row needs.
      const KINDS = {
        template_purchase: { noun: 'template', collection: 'templates' },
        block_purchase: { noun: 'block', collection: 'blocks' },
        block_pack_purchase: { noun: 'pack', collection: 'block-packs' },
      } as const

      const kind = KINDS[body.type]
      const idInput =
        body.type === 'block_purchase'
          ? body.blockId
          : body.type === 'block_pack_purchase'
            ? body.blockPackId
            : body.templateId
      if (!idInput) return badRequest(`A ${kind.noun} is required.`)

      const item = (await payload.findByID({
        collection: kind.collection,
        id: Number(idInput),
        depth: 0,
        overrideAccess: true,
        req,
      })) as Template | Block | BlockPack

      const problem = purchaseProblem(kind.noun, item.listing)
      if (problem) return badRequest(problem)

      if (body.type === 'block_purchase') blockId = item.id
      else if (body.type === 'block_pack_purchase') blockPackId = item.id
      else templateId = item.id
      sellerTeam = relId(item.team)
      amountCents = item.listing?.priceCents ?? 0
      currency = item.listing?.currency ?? 'IDR'

      // The split is frozen onto the order at request time, from the share agreed
      // on the listing. Recomputing it at payout would silently re-price sales
      // already made whenever the platform's cut changed.
      const split = splitRevenue(amountCents, item.listing?.revenueSharePercent ?? undefined)
      platformFeeCents = split.platformFeeCents
      sellerNetCents = split.sellerNetCents
    }

    // Checked *after* resolving the plan, so a request naming a plan that does not
    // exist still 404s rather than being masked by this conflict.
    const open = await findOpenOrder(payload, teamId, req)
    if (open) {
      const message =
        'This space already has an order awaiting payment. Cancel it, or wait for it ' +
        'to be confirmed, before starting another.'

      // The detail rides inside `errors[0]`, not beside it. `@payloadcms/sdk`
      // throws `PayloadSDKError` on a non-2xx and keeps only `message` and
      // `errors` — every other top-level key of the body is discarded, and the
      // `response` it attaches has already had its stream consumed. So a payload
      // put at the top level would reach the browser as nothing at all.
      return Response.json(
        {
          message,
          errors: [
            {
              message,
              code: ORDER_ALREADY_OPEN,
              order: orderSummary(open),
              // True when they asked for the very thing already ordered, so the UI
              // can say "you already requested this" rather than "you have another".
              isSameRequest:
                open.type === body.type &&
                (planId
                  ? relId(open.plan) === planId
                  : blockId
                    ? relId(open.block) === blockId
                    : blockPackId
                      ? relId(open.blockPack) === blockPackId
                      : relId(open.template) === templateId),
            },
          ],
        },
        { status: 409 },
      )
    }

    const order = await payload.create({
      collection: 'orders',
      data: {
        type: body.type,
        team: teamId,
        requestedBy: currentUser.id,
        ...(planId ? { plan: planId } : {}),
        ...(templateId ? { template: templateId } : {}),
        ...(blockId ? { block: blockId } : {}),
        ...(blockPackId ? { blockPack: blockPackId } : {}),
        ...(sellerTeam ? { sellerTeam } : {}),
        ...(seatQuantity ? { quantity: seatQuantity } : {}),
        ...(teamName ? { teamName } : {}),
        amountCents,
        currency,
        platformFeeCents,
        sellerNetCents,
        status: 'pending',
        note: body.note,
      },
      // The customer is not allowed to write `orders` (admin-only access), but
      // this handler has already authorized them and computed every value.
      overrideAccess: true,
      req,
    })

    return Response.json(orderSummary(order as never), { status: 201 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) {
      return notFound()
    }
    req.payload.logger.error({ err }, 'Failed to create an order request')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
