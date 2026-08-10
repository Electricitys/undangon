import type { Template } from '@/payload-types'
import {
  toMarketplaceListing as toListing,
  type MarketplaceListing,
} from '@/marketplace/projection'

/**
 * The template view of the shared marketplace projection.
 *
 * The whitelist, the designer opt-in rule and `marketplaceWhere` are shared with
 * blocks and packs (`@/marketplace/projection`) — one shop, one set of rules about
 * what a stranger may see. This file keeps the template-shaped call signature its
 * two handlers already use.
 */
export { marketplaceWhere } from '@/marketplace/projection'
export type { MarketplaceListing } from '@/marketplace/projection'

export const toMarketplaceListing = (template: Template): MarketplaceListing =>
  toListing('template', template)
