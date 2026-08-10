/**
 * Whether a marketplace item is for sale, and on what terms — the closed enums
 * behind every `listing` group.
 *
 * Shared by templates, blocks and block packs. They differ in what they *are* and
 * in what makes a submission complete, but not in how a listing is reviewed or in
 * what the three sale models mean, so those rules live here once.
 *
 * **`listing` is orthogonal to `visibility`, and both must be satisfied.**
 * `visibility` answers "is this row reachable at all" (it is the authority for
 * `contentRead` and the by-slug endpoints); `listing` answers "is it advertised in
 * the marketplace, and what does it cost". An item can be `public` without ever
 * being listed — that is the normal state of the free catalog — and a listing is
 * only shown when its item is *also* public, so unpublishing pulls it from the shop
 * without a second action.
 *
 * Adding a value to either enum requires a migration for every collection that uses
 * it: Postgres `select` fields are real enum types, and versioned collections carry
 * a second `_<slug>_v` mirror.
 */

/**
 * The review lifecycle. A designer moves `none → pending` and can withdraw;
 * everything else is an operator's decision. The per-collection
 * `PATCH /<slug>/listing/:id` endpoint is the only legitimate writer — the field
 * itself is admin-only, the same shape `visibility` uses with `/publish/:id`.
 */
export const LISTING_STATUSES = [
  'none',
  'pending',
  'listed',
  'rejected',
  'delisted',
] as const

export type ListingStatus = (typeof LISTING_STATUSES)[number]

/**
 * How a customer comes to be allowed to use the item.
 *
 * The three collapse to **one** entitlement question at the point of use — see
 * `utils/template-access.ts` and `utils/block-access.ts`. That is the whole reason
 * the marketplace can carry a Canva-style included tier and per-item sales without
 * forking any code:
 *
 * - `free` — anyone signed in. The existing catalog, and a designer's freebies.
 * - `included` — needs a plan with `features.marketplaceAccess`. The designer
 *   earns a usage royalty from the pool rather than a sale price.
 * - `exclusive` — needs a purchase, recorded as a `licenses` row.
 */
export const LISTING_MODELS = ['free', 'included', 'exclusive'] as const

export type ListingModel = (typeof LISTING_MODELS)[number]

/** Only a listed item appears in the marketplace. */
export const isListed = (status?: string | null): boolean => status === 'listed'

/** `exclusive` is the only model with a price of its own. */
export const isPriced = (model?: string | null): boolean => model === 'exclusive'

/**
 * Transitions the designer owning the item may make.
 *
 * Withdrawing from `listed` goes to `none` rather than `delisted`: `delisted` is
 * an operator's verdict ("we took this down"), and conflating the two would lose
 * the distinction that matters when a designer asks why their work vanished.
 */
export const DESIGNER_LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  none: ['pending'],
  pending: ['none'], // withdraw a submission still in review
  listed: ['none'], // take my own item off sale
  rejected: ['pending'], // resubmit after fixing what was flagged
  delisted: ['pending'], // appeal by resubmitting
}

/** Transitions an admin may make. Deliberately the full graph. */
export const ADMIN_LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  none: ['pending', 'listed'],
  pending: ['listed', 'rejected'],
  listed: ['delisted', 'none'],
  rejected: ['pending', 'listed', 'none'],
  delisted: ['listed', 'none'],
}

export const canTransitionListing = (
  from: ListingStatus,
  to: ListingStatus,
  isAdmin: boolean,
): boolean =>
  (isAdmin ? ADMIN_LISTING_TRANSITIONS : DESIGNER_LISTING_TRANSITIONS)[from]?.includes(
    to,
  ) ?? false
