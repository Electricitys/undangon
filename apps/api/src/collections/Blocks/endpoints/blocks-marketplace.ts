import { type PayloadHandler, type Where } from 'payload'
import type { Block } from '@/payload-types'
import { marketplaceWhere, toMarketplaceListing } from '@/marketplace/projection'
import { LISTING_MODELS } from '@/marketplace/listing'
import { notFound } from '@/utils/endpoint-responses'
import { BLOCK_ROLES } from '../roles'

const MAX_LIMIT = 48

const SORTS: Record<string, string> = {
  newest: '-listing.listedAt',
  oldest: 'listing.listedAt',
  price_asc: 'listing.priceCents',
  price_desc: '-listing.priceCents',
  title: 'title',
}

/**
 * `GET /api/blocks/marketplace` — the public shop window for blocks.
 *
 * The same deliberate exception to "public endpoints expose no list form" that
 * `/templates/marketplace` is, and safe for the same reasons: `marketplaceWhere`
 * admits only listed *and* public rows, and the projection carries no `content`,
 * no team id, and attribution only where a space opted in.
 *
 * Filters mirror the block library panel's, so a buyer who found something on the
 * public shop can find it again inside the editor.
 */
export const BlocksMarketplaceHandler: PayloadHandler = async (req) => {
  const params = new URL(req.url ?? '', 'http://localhost').searchParams

  const and: Where[] = [marketplaceWhere()]

  const role = params.get('role')
  if (role && (BLOCK_ROLES as readonly string[]).includes(role)) {
    and.push({ role: { equals: role } })
  }

  const model = params.get('model')
  if (model && (LISTING_MODELS as readonly string[]).includes(model)) {
    and.push({ 'listing.model': { equals: model } })
  }

  // Free-text over the two fields a buyer actually scans. Deliberately not
  // `content`: matching inside the fragment would both leak its contents through
  // search results and be unindexable.
  const search = params.get('search')?.trim()
  if (search) {
    and.push({ or: [{ title: { like: search } }, { description: { like: search } }] })
  }

  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(params.get('limit')) || 24))
  const page = Math.max(1, Number(params.get('page')) || 1)
  const sort = SORTS[params.get('sort') ?? 'newest'] ?? SORTS.newest

  const found = await req.payload.find({
    collection: 'blocks',
    where: { and },
    sort,
    limit,
    page,
    depth: 1,
    // Intentional: the caller is anonymous by design, and `marketplaceWhere` is
    // the access rule.
    overrideAccess: true,
    req,
  })

  return Response.json({
    docs: found.docs.map((doc) => toMarketplaceListing('block', doc as Block)),
    totalDocs: found.totalDocs,
    totalPages: found.totalPages,
    page: found.page,
    limit: found.limit,
    hasNextPage: found.hasNextPage,
  })
}

/**
 * `GET /api/blocks/marketplace/:slug` — listing detail.
 *
 * Metadata, price and designer. Never the fragment: this route is anonymous, and
 * the whole point of the field gate is that there is no anonymous path to a
 * block's design. Templates have one (`/templates/public/:slug`, needed to render
 * `/t/[slug]`) and it is the accepted leak in the marketplace; blocks never
 * needed a standalone render, so the hole is simply not opened.
 */
export const BlockMarketplaceDetailHandler: PayloadHandler = async (req) => {
  const slug = (req.routeParams as { slug?: string } | undefined)?.slug
  if (!slug) return notFound()

  const found = await req.payload.find({
    collection: 'blocks',
    where: { and: [marketplaceWhere(), { slug: { equals: slug } }] },
    limit: 1,
    depth: 1,
    overrideAccess: true,
    req,
  })

  const doc = found.docs[0] as Block | undefined
  if (!doc) return notFound()

  return Response.json(toMarketplaceListing('block', doc))
}
