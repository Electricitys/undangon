import type { PayloadHandler } from 'payload'
import type { Template } from '@/payload-types'
import { badRequest, notFound } from '@/utils/endpoint-responses'
import { marketplaceWhere, toMarketplaceListing } from './marketplace-projection'

/**
 * One listing, by slug, with no credentials — what the public detail page renders.
 *
 * Separate from `GET /templates/public/:slug` on purpose. That endpoint exists to
 * *render* a template and therefore returns `data`; this one exists to *sell* one
 * and must not. Reusing it here would have handed the project JSON to every visitor
 * reading a price.
 *
 * 404s an unlisted slug exactly as it 404s an unknown one, so the endpoint never
 * confirms that a template exists but is not for sale.
 */
export const TemplateMarketplaceDetailHandler: PayloadHandler = async (req) => {
  const slug = req.routeParams?.slug

  if (typeof slug !== 'string' || !slug) return badRequest('A slug is required.')

  const found = await req.payload.find({
    collection: 'templates',
    where: { and: [{ slug: { equals: slug } }, marketplaceWhere()] },
    limit: 1,
    depth: 1,
    overrideAccess: true,
    req,
  })

  const template = found.docs[0] as Template | undefined
  if (!template) return notFound()

  return Response.json(toMarketplaceListing(template))
}
