import type { PayloadHandler, Where } from 'payload'
import type { Template } from '@/payload-types'
import { TEMPLATE_CATEGORIES } from '../categories'
import { LISTING_MODELS } from '../listing'
import { marketplaceWhere, toMarketplaceListing } from './marketplace-projection'

const MAX_LIMIT = 48

const SORTS: Record<string, string> = {
  newest: '-listing.listedAt',
  oldest: 'listing.listedAt',
  price_asc: 'listing.priceCents',
  price_desc: '-listing.priceCents',
  title: 'title',
}

/**
 * The public shop window: listed templates, no credentials.
 *
 * **A deliberate exception to "public endpoints expose no list form."** That rule
 * exists because listing *invitations* would enumerate other people's events; a
 * marketplace nobody can browse is not a marketplace. What the rule really
 * protects — private content and private identities — is preserved by
 * `marketplaceWhere` (listed *and* public only) and the projection (no project
 * JSON, no team ids, attribution only where a space opted in).
 *
 * Filters are read from the query string and validated against the same enums the
 * collection uses, so an unknown value is ignored rather than passed to the query
 * layer. `limit` is capped because this is the one endpoint an anonymous caller can
 * page through.
 */
export const TemplatesMarketplaceHandler: PayloadHandler = async (req) => {
  const params = new URL(req.url ?? '', 'http://localhost').searchParams

  const and: Where[] = [marketplaceWhere()]

  const category = params.get('category')
  if (category && (TEMPLATE_CATEGORIES as readonly string[]).includes(category)) {
    and.push({ category: { equals: category } })
  }

  const model = params.get('model')
  if (model && (LISTING_MODELS as readonly string[]).includes(model)) {
    and.push({ 'listing.model': { equals: model } })
  }

  // Free-text over the two fields a buyer actually scans. Deliberately not `data`:
  // matching inside the project JSON would both leak its contents through search
  // results and be unindexable.
  const search = params.get('search')?.trim()
  if (search) {
    and.push({
      or: [{ title: { like: search } }, { description: { like: search } }],
    })
  }

  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(params.get('limit')) || 24))
  const page = Math.max(1, Number(params.get('page')) || 1)
  const sort = SORTS[params.get('sort') ?? 'newest'] ?? SORTS.newest

  const found = await req.payload.find({
    collection: 'templates',
    where: { and },
    sort,
    limit,
    page,
    // Populates `thumbnailAsset` and `team` — the projection reads the thumbnail
    // path and the opted-in designer name from them and discards the rest.
    depth: 1,
    // Intentional: the caller is anonymous by design, and `marketplaceWhere` is
    // the access rule.
    overrideAccess: true,
    req,
  })

  return Response.json({
    docs: found.docs.map((doc) => toMarketplaceListing(doc as Template)),
    totalDocs: found.totalDocs,
    totalPages: found.totalPages,
    page: found.page,
    limit: found.limit,
    hasNextPage: found.hasNextPage,
  })
}
