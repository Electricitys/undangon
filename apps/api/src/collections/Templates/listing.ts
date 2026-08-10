/**
 * Template-specific listing rules.
 *
 * The enums, the transition graphs and the `isListed` / `isPriced` predicates are
 * **shared with blocks and block packs** and live in `@/marketplace/listing`. They
 * are re-exported here so that every existing `from '../listing'` import keeps
 * working and so a reader landing on a template file still finds the vocabulary
 * next to the rule that uses it.
 *
 * What genuinely differs per kind is what makes a submission complete — a template
 * needs a rendered preview and a public page, a block needs a role and a cover.
 * That is the only thing this file still owns.
 */

export {
  LISTING_STATUSES,
  LISTING_MODELS,
  DESIGNER_LISTING_TRANSITIONS,
  ADMIN_LISTING_TRANSITIONS,
  canTransitionListing,
  isListed,
  isPriced,
} from '@/marketplace/listing'

export type { ListingStatus, ListingModel } from '@/marketplace/listing'

import { isPriced } from '@/marketplace/listing'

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
