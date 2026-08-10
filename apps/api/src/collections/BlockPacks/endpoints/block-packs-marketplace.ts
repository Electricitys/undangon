import type { PayloadHandler, Where } from 'payload'
import type { Block, BlockPack } from '@/payload-types'
import { marketplaceWhere, toMarketplaceListing } from '@/marketplace/projection'
import { LISTING_MODELS } from '@/marketplace/listing'
import { notFound } from '@/utils/endpoint-responses'

const MAX_LIMIT = 48

const SORTS: Record<string, string> = {
  newest: '-listing.listedAt',
  oldest: 'listing.listedAt',
  price_asc: 'listing.priceCents',
  price_desc: '-listing.priceCents',
  title: 'title',
}

/** `GET /api/block-packs/marketplace` — the public shop window for packs. */
export const BlockPacksMarketplaceHandler: PayloadHandler = async (req) => {
  const params = new URL(req.url ?? '', 'http://localhost').searchParams

  const and: Where[] = [marketplaceWhere()]

  const model = params.get('model')
  if (model && (LISTING_MODELS as readonly string[]).includes(model)) {
    and.push({ 'listing.model': { equals: model } })
  }

  const search = params.get('search')?.trim()
  if (search) {
    and.push({ or: [{ title: { like: search } }, { description: { like: search } }] })
  }

  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(params.get('limit')) || 24))
  const page = Math.max(1, Number(params.get('page')) || 1)
  const sort = SORTS[params.get('sort') ?? 'newest'] ?? SORTS.newest

  const found = await req.payload.find({
    collection: 'block-packs',
    where: { and },
    sort,
    limit,
    page,
    depth: 1,
    overrideAccess: true,
    req,
  })

  return Response.json({
    docs: found.docs.map((doc) => toMarketplaceListing('block-pack', doc as BlockPack)),
    totalDocs: found.totalDocs,
    totalPages: found.totalPages,
    page: found.page,
    limit: found.limit,
    hasNextPage: found.hasNextPage,
  })
}

/**
 * `GET /api/block-packs/marketplace/:slug` — listing detail.
 *
 * Unlike a block or a template, a pack's detail page **lists what is inside** —
 * that is the thing being bought, and a bundle whose contents are hidden is not
 * a bundle. Each member is projected through the same anonymous whitelist, so a
 * pack page still leaks no fragment and no team id.
 */
export const BlockPackMarketplaceDetailHandler: PayloadHandler = async (req) => {
  const slug = (req.routeParams as { slug?: string } | undefined)?.slug
  if (!slug) return notFound()

  const found = await req.payload.find({
    collection: 'block-packs',
    where: { and: [marketplaceWhere(), { slug: { equals: slug } }] },
    limit: 1,
    depth: 2,
    overrideAccess: true,
    req,
  })

  const doc = found.docs[0] as BlockPack | undefined
  if (!doc) return notFound()

  const members = (doc.blocks ?? []).filter(
    (block): block is Block => typeof block === 'object' && block !== null,
  )

  return Response.json({
    ...toMarketplaceListing('block-pack', doc),
    blocks: members.map((block) => toMarketplaceListing('block', block)),
  })
}
