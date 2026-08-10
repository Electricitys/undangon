/**
 * Block-specific listing rules.
 *
 * The enums, transition graphs and predicates are shared with templates and packs
 * — see `@/marketplace/listing`. Re-exported here so a reader working on blocks
 * finds the vocabulary beside the rule that uses it.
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
import type { StoredBlockFragment } from './fragment-schema'

/**
 * What a block submission must have before a reviewer sees it.
 *
 * Differs from the template list in two ways that matter. A block has no public
 * page of its own, so there is nothing to "open once in the editor" — the preview
 * that sells it is the **cover image the designer chooses**, which is why that is
 * required here and merely nice-to-have on a template. And a block with an empty
 * fragment is the one failure a reviewer genuinely cannot spot: it looks like a
 * finished listing and inserts nothing.
 */
export const blockSubmissionProblems = (block: {
  title?: string | null
  description?: string | null
  role?: string | null
  coverAsset?: unknown
  thumbnailAsset?: unknown
  visibility?: string | null
  content?: StoredBlockFragment | null
  listing?: { model?: string | null; priceCents?: number | null } | null
}): string[] => {
  const problems: string[] = []

  if (!block.description?.trim()) {
    problems.push('Add a description — it is what a buyer reads on the listing.')
  }
  if (!block.role || block.role === 'other') {
    problems.push(
      'Choose the section this block is for. “Other” is not browsable, so nobody will find it.',
    )
  }
  if (!block.coverAsset && !block.thumbnailAsset) {
    problems.push(
      'Add a cover image. A block has no page of its own, so the cover is the whole shop window.',
    )
  }
  if (!block.content?.components?.length) {
    problems.push('This block is empty. Save it from the editor before listing it.')
  }
  if (block.visibility !== 'public') {
    problems.push('Publish the block first — a listing only shows while it is public.')
  }
  if (isPriced(block.listing?.model) && !(block.listing?.priceCents ?? 0)) {
    problems.push('Set a price, or change the model to free or included.')
  }

  return problems
}
