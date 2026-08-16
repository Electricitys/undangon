import { isPriced } from './listing'
import type { StoredListing } from './listing-fields'

/**
 * Whether the marketplace may sell an item *by itself* — the `exclusive` model.
 *
 * **Off by default, and off for a business reason rather than a technical one.**
 * Taking money already works: a customer transfers by bank quoting an order
 * number and an operator marks the order paid. What does not exist is the way
 * back out — `/studio/earnings` is a report with no wallet behind it, and nothing
 * prices a plan-`included` use at all. So a completed per-item sale would leave
 * the platform holding a designer's 70% with no mechanism to send it. Closing the
 * model is the honest position; the alternative is collecting against a debt we
 * cannot settle.
 *
 * `free` and `included` are unaffected — the shop, the review queue, the licence
 * rails and every entitlement check keep working exactly as before.
 *
 * **This gates the two write paths only, never the resolvers.** `LISTING_MODELS`
 * still has three members and `resolveTemplateAccess` / `resolveBlockAccess` must
 * keep answering `needs_purchase` for any row that was listed as `exclusive`
 * before this landed. Deleting the value from the enum instead would cost a
 * Postgres migration across three collections plus their versioned `_v` mirrors,
 * and — far worse — a resolver that no longer recognised the model would be one
 * refactor away from handing a paid design out for free.
 *
 * Flip it back on with `MARKETPLACE_PAID_ITEMS=on` once payouts exist. That is
 * tracked as the Payouts item in `docs/ROADMAP.md`; the reasoning is
 * `docs/decisions/0016-per-item-sales-closed-until-payouts.md`.
 *
 * A **function** rather than a module-level constant, deliberately: the env var is
 * read at call time so a test can open and close the shop around a single case.
 * A constant would freeze whatever the environment held at import, and the one
 * thing this file must keep pinned is that the flag is a *switch* — the day
 * payouts land, the flag-on behaviour has to still work, and that is only
 * provable if both states are testable in one run.
 */
export const paidItemsEnabled = (): boolean =>
  process.env.MARKETPLACE_PAID_ITEMS === 'on'

/**
 * What a designer is told when they try to price an item. Names the two models
 * that *are* open, because "no" without a route onward is the version of this
 * message that generates a support ticket.
 */
export const PAID_ITEMS_CLOSED_MESSAGE =
  'Per-item sales are not open yet. List it as Free, or as Included with a plan.'

/**
 * Why this listing request is refused while per-item sales are closed, or `null`
 * if it may proceed. Shared by all three `PATCH /<slug>/listing/:id` endpoints,
 * for the same reason the `listing` group itself is shared: a rule about what may
 * be sold that templates and blocks could answer differently is a rule with a
 * hole in it.
 *
 * **Two refusals, and deliberately not a third.** Naming the priced model is
 * refused outright, and so is *advertising* a row that already carries it — the
 * case of a designer who priced something before the flag went off and now
 * submits with nothing but `{status:'pending'}` in the body.
 *
 * What stays open is every way *out*: converting a legacy exclusive row to `free`
 * or `included`, and taking it off sale, both still work with the flag off. That
 * is not a leniency, it is the point — the pre-deploy cleanup has to be doable
 * without opening the shop to do it.
 */
export const closedPaidListingProblem = (
  requestedModel: string | null | undefined,
  merged: StoredListing,
): string | null => {
  if (paidItemsEnabled()) return null
  if (isPriced(requestedModel)) return PAID_ITEMS_CLOSED_MESSAGE
  if (isPriced(merged.model) && (merged.status === 'pending' || merged.status === 'listed')) {
    return PAID_ITEMS_CLOSED_MESSAGE
  }
  return null
}
