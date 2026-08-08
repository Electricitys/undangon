import type { Where } from 'payload'
import type { Media, Team, Template } from '@/payload-types'

/**
 * What an anonymous visitor may see of a listed template.
 *
 * A whitelist, like `createPublicDocHandler`'s, and for the same reason — adding a
 * field to `templates` must never publish it by accident. Note the two deliberate
 * omissions: **`data`**, because the project JSON is the thing being sold, and
 * **`team`**, because a team id is internal plumbing. Attribution goes through
 * `publicProfile` instead, and only when the space opted in.
 */
export type MarketplaceListing = {
  id: number
  title: string
  slug: string | null
  description: string | null
  category: string
  /** Relative upload path; the web app prefixes its own origin. */
  thumbnailUrl: string | null
  model: string
  priceCents: number
  currency: string
  listedAt: string | null
  updatedAt: string | null
  designer: { displayName: string } | null
}

const thumbnailOf = (template: Template): string | null => {
  const asset = template.thumbnailAsset
  if (!asset || typeof asset !== 'object') return null
  const media = asset as Partial<Media>
  return media.thumbnailURL ?? media.url ?? null
}

/**
 * Attribution, or nothing.
 *
 * Absent unless the owning space set `isPublicDesigner` — an opt-in, because a
 * personal space is named after a real person and listing a template must not
 * publish their name as a side effect. Unattributed listings read as platform
 * templates, which is also what the AI-seeding plan needs.
 */
const designerOf = (template: Template): { displayName: string } | null => {
  const team = template.team
  if (!team || typeof team !== 'object') return null
  const profile = (team as Team).publicProfile
  if (!profile?.isPublicDesigner) return null
  return { displayName: profile.displayName?.trim() || (team as Team).name }
}

export const toMarketplaceListing = (template: Template): MarketplaceListing => ({
  id: template.id,
  title: template.title,
  slug: template.slug ?? null,
  description: template.description ?? null,
  category: template.category ?? 'other',
  thumbnailUrl: thumbnailOf(template),
  model: template.listing?.model ?? 'free',
  priceCents: template.listing?.priceCents ?? 0,
  currency: template.listing?.currency ?? 'IDR',
  listedAt: template.listing?.listedAt ?? null,
  updatedAt: template.updatedAt ?? null,
  designer: designerOf(template),
})

/**
 * The only rows the marketplace ever serves.
 *
 * **Both conditions, always.** `listing.status` is the shop's decision and
 * `visibility` is the designer's — so unpublishing a template pulls it from sale
 * without a second action, and approving a listing cannot expose a private
 * template. Every marketplace query composes this rather than restating it.
 */
export const marketplaceWhere = (): Where => {
  const and: Where[] = [
    { visibility: { equals: 'public' } },
    { 'listing.status': { equals: 'listed' } },
  ]
  return { and }
}
