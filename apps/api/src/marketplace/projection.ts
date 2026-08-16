import type { Where } from 'payload'
import type { Media, Team } from '@/payload-types'
import type { MarketplaceKind } from './kinds'

/**
 * What an anonymous visitor may see of any listed item.
 *
 * A whitelist, and for the reason whitelists exist here — adding a field to
 * `templates` or `blocks` must never publish it by accident. Note the two
 * deliberate omissions that apply to every kind: the **payload being sold**
 * (`templates.data`, `blocks.content`), and **`team`**, because a team id is
 * internal plumbing. Attribution goes through `publicProfile` instead, and only
 * when the space opted in.
 *
 * One flat shape across kinds rather than a discriminated union: the shop renders
 * one grid of cards, and a card that has to branch on kind before it can read a
 * title is a card that will drift. `category` is template-only and `role` is
 * block-only, so each is nullable rather than absent.
 */
export type MarketplaceListing = {
  id: number
  kind: MarketplaceKind
  title: string
  slug: string | null
  description: string | null
  /** Templates only — the event category. */
  category: string | null
  /** Blocks only — which section of an invitation this is. */
  role: string | null
  /** Relative upload paths; the web app prefixes its own origin. */
  thumbnailUrl: string | null
  coverUrl: string | null
  model: string
  priceCents: number
  currency: string
  listedAt: string | null
  updatedAt: string | null
  designer: { displayName: string } | null
  /** Packs only — how many blocks the buyer gets. */
  blockCount: number | null
}

/** A populated upload relationship, or null. */
const uploadUrl = (asset: unknown): string | null => {
  if (!asset || typeof asset !== 'object') return null
  const media = asset as Partial<Media>
  return media.thumbnailURL ?? media.url ?? null
}

/**
 * Attribution, or nothing.
 *
 * Absent unless the owning space set `isPublicDesigner` — an opt-in, because a
 * personal space is named after a real person and listing something must not
 * publish their name as a side effect. Unattributed listings read as platform
 * content, which is also what the AI-seeding plan needs.
 */
const designerOf = (team: unknown): { displayName: string } | null => {
  if (!team || typeof team !== 'object') return null
  const profile = (team as Team).publicProfile
  if (!profile?.isPublicDesigner) return null
  return { displayName: profile.displayName?.trim() || (team as Team).name }
}

/** The subset of any sellable row this projection reads. */
type ProjectableItem = {
  id: number
  title: string
  slug?: string | null
  description?: string | null
  category?: string | null
  role?: string | null
  coverAsset?: unknown
  thumbnailAsset?: unknown
  team?: unknown
  blocks?: unknown[] | null
  updatedAt?: string | null
  listing?: {
    model?: string | null
    priceCents?: number | null
    currency?: string | null
    listedAt?: string | null
  } | null
}

export const toMarketplaceListing = (
  kind: MarketplaceKind,
  item: ProjectableItem,
): MarketplaceListing => ({
  id: item.id,
  kind,
  title: item.title,
  slug: item.slug ?? null,
  description: item.description ?? null,
  category: item.category ?? null,
  role: item.role ?? null,
  // Cover first, snapshot second. `coverAsset` is a deliberate upload and
  // `thumbnailAsset` is a machine screenshot of the canvas, so a designer who
  // takes the trouble to choose a shop image has to out-rank the automatic one —
  // otherwise the upload silently does nothing. This is the single place the
  // precedence is decided for every public surface; the panel's own copy of the
  // rule lives in `apps/web/components/utils/preview-image.ts`.
  thumbnailUrl: uploadUrl(item.coverAsset) ?? uploadUrl(item.thumbnailAsset),
  coverUrl: uploadUrl(item.coverAsset),
  model: item.listing?.model ?? 'free',
  priceCents: item.listing?.priceCents ?? 0,
  currency: item.listing?.currency ?? 'IDR',
  listedAt: item.listing?.listedAt ?? null,
  updatedAt: item.updatedAt ?? null,
  designer: designerOf(item.team),
  blockCount: Array.isArray(item.blocks) ? item.blocks.length : null,
})

/**
 * The only rows the marketplace ever serves, for any kind.
 *
 * **Both conditions, always.** `listing.status` is the shop's decision and
 * `visibility` is the designer's — so unpublishing pulls an item from sale without
 * a second action, and approving a listing cannot expose a private row. Every
 * marketplace query composes this rather than restating it.
 */
export const marketplaceWhere = (): Where => ({
  and: [{ visibility: { equals: 'public' } }, { 'listing.status': { equals: 'listed' } }],
})
