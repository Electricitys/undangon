/**
 * Whether a template is for sale, and on what terms — the closed enums behind
 * the `templates.listing` group.
 *
 * **`listing` is orthogonal to `visibility`, and both must be satisfied.**
 * `visibility` answers "is this row reachable at all" (it is the authority for
 * `contentRead`, the public by-slug endpoint and the signed-in `/catalog`);
 * `listing` answers "is it advertised in the marketplace, and what does it cost".
 * A template can be `public` without ever being listed — that is the normal state
 * of the free catalog — and a listing is only shown when its template is *also*
 * public, so unpublishing pulls it from the shop without a second action.
 *
 * Adding a value to either enum requires a migration: Postgres `select` fields
 * are real enum types, and versioned collections carry a second `_templates_v`
 * mirror.
 */

/**
 * The review lifecycle. A designer moves `none → pending` and can withdraw;
 * everything else is an operator's decision. `PATCH /templates/listing/:id` is
 * the only legitimate writer — the field itself is admin-only, the same shape
 * `visibility` uses with `/publish/:id`.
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
 * How a customer comes to be allowed to use the template.
 *
 * The three collapse to **one** entitlement question at the point of use — see
 * `utils/template-access.ts`. That is the whole reason the marketplace can carry
 * a Canva-style included tier and per-template sales without forking any code:
 *
 * - `free` — anyone signed in. The existing catalog.
 * - `included` — needs a plan with `features.marketplaceAccess`. The designer
 *   earns a usage royalty from the pool rather than a sale price.
 * - `exclusive` — needs a purchase, recorded as a `licenses` row.
 */
export const LISTING_MODELS = ['free', 'included', 'exclusive'] as const

export type ListingModel = (typeof LISTING_MODELS)[number]

/** Only a listed template appears in the marketplace. */
export const isListed = (status?: string | null): boolean => status === 'listed'

/** `exclusive` is the only model with a price of its own. */
export const isPriced = (model?: string | null): boolean => model === 'exclusive'

/**
 * Transitions the designer owning the template may make.
 *
 * Withdrawing from `listed` goes to `none` rather than `delisted`: `delisted` is
 * an operator's verdict ("we took this down"), and conflating the two would lose
 * the distinction that matters when a designer asks why their template vanished.
 */
export const DESIGNER_LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  none: ['pending'],
  pending: ['none'], // withdraw a submission still in review
  listed: ['none'], // take my own template off sale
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

/**
 * A submission must be complete enough to review, checked here rather than left
 * to the reviewer: an admin opening an empty listing has learned nothing, and the
 * designer finds out days later.
 */
export const listingSubmissionProblems = (template: {
  title?: string | null
  description?: string | null
  thumbnailAsset?: unknown
  visibility?: string | null
  listing?: { model?: string | null; priceCents?: number | null } | null
}): string[] => {
  const problems: string[] = []

  if (!template.description?.trim()) {
    problems.push('Add a description — it is what a buyer reads on the listing.')
  }
  if (!template.thumbnailAsset) {
    problems.push('Open the template in the editor and save once, so it has a preview image.')
  }
  if (template.visibility !== 'public') {
    problems.push('Publish the template first — a listing only shows while it is public.')
  }
  if (isPriced(template.listing?.model) && !(template.listing?.priceCents ?? 0)) {
    problems.push('Set a price, or change the model to free or included.')
  }

  return problems
}
