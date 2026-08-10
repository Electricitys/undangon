/**
 * Block-pack listing rules.
 *
 * Enums, transition graphs and predicates are shared with templates and blocks —
 * see `@/marketplace/listing`.
 */

export {
  LISTING_STATUSES,
  LISTING_MODELS,
  canTransitionListing,
  isListed,
  isPriced,
} from '@/marketplace/listing'

export type { ListingStatus, ListingModel } from '@/marketplace/listing'

import { isPriced } from '@/marketplace/listing'
import { relId } from '@/utils/rel-id'
import type { Block } from '@/payload-types'

/** The minimum size that makes a pack a pack rather than a badly-priced block. */
export const MIN_PACK_BLOCKS = 2

/**
 * What a pack submission must have before a reviewer sees it.
 *
 * Two of these are about the *offer* rather than the artefact, and they exist
 * because a pack is the one listing that can be dishonest without being wrong:
 *
 * - A pack of one is a block with a different price tag.
 * - A pack that costs more than buying its own members separately is a strictly
 *   worse deal presented as a bundle. A buyer discovers that after paying, and
 *   the resulting support ticket lands on the platform, not the designer.
 *
 * `members` is passed already resolved because the caller has them in hand — the
 * listing endpoint loads them to check ownership anyway.
 */
export const packSubmissionProblems = (
  pack: {
    title?: string | null
    description?: string | null
    coverAsset?: unknown
    visibility?: string | null
    team?: unknown
    listing?: { model?: string | null; priceCents?: number | null } | null
  },
  members: Block[],
): string[] => {
  const problems: string[] = []

  if (!pack.description?.trim()) {
    problems.push('Add a description — it is what a buyer reads on the listing.')
  }
  if (!pack.coverAsset) {
    problems.push('Add a cover image. A pack has no page of its own to preview.')
  }
  if (members.length < MIN_PACK_BLOCKS) {
    problems.push(
      `A pack needs at least ${MIN_PACK_BLOCKS} blocks. Sell a single block on its own instead.`,
    )
  }

  const packTeam = relId(pack.team)
  if (packTeam && members.some((block) => relId(block.team) !== packTeam)) {
    problems.push(
      'Every block in a pack must belong to the same space — you can only sell your own work.',
    )
  }

  const price = pack.listing?.priceCents ?? 0
  if (isPriced(pack.listing?.model)) {
    if (!price) {
      problems.push('Set a price, or change the model to free or included.')
    } else {
      const dearest = members.reduce((max, block) => {
        const memberPrice = isPriced(block.listing?.model)
          ? (block.listing?.priceCents ?? 0)
          : 0
        return Math.max(max, memberPrice)
      }, 0)
      if (dearest >= price) {
        problems.push(
          'One of these blocks costs as much on its own as the whole pack. Lower the block, or raise the pack.',
        )
      }
    }
  }

  if (pack.visibility !== 'public') {
    problems.push('Publish the pack first — a listing only shows while it is public.')
  }

  return problems
}
