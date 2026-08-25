import type { PayloadHandler } from 'payload'
import { readContentFields, readContentLayoutFromProject } from '@repo/editor/content-fields'
import type { Template } from '@/payload-types'
import { badRequest, notFound } from '@/utils/endpoint-responses'
import { marketplaceWhere } from './marketplace-projection'

/**
 * A listing's content-field *declarations*, by slug, with no credentials — what
 * the anonymous onboarding form (`/start/[slug]`) renders.
 *
 * Sits deliberately between the two endpoints that already exist. The
 * marketplace detail returns metadata and price but never `data`; the public
 * render endpoint returns all of `data` because it has to draw the page. An
 * anonymous *form* needs neither: it needs the field labels, controls, groups
 * and defaults — a couple of kilobytes of schema — and handing it the whole
 * project JSON would couple the funnel to the accepted `priced-template-lift`
 * risk for no reason. Field declarations are not the design.
 *
 * Same `marketplaceWhere()` as the detail endpoint, so an unlisted slug 404s
 * exactly as an unknown one does and this endpoint never confirms that a
 * template exists but is not for sale.
 */
export const TemplateContentFieldsHandler: PayloadHandler = async (req) => {
  const slug = req.routeParams?.slug

  if (typeof slug !== 'string' || !slug) return badRequest('A slug is required.')

  const found = await req.payload.find({
    collection: 'templates',
    where: { and: [{ slug: { equals: slug } }, marketplaceWhere()] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const template = found.docs[0] as Template | undefined
  if (!template) return notFound()

  const projectData = template.data ?? {}

  return Response.json({
    id: template.id,
    slug: template.slug,
    title: template.title,
    model: template.listing?.model ?? 'free',
    fields: readContentFields(projectData),
    layout: readContentLayoutFromProject(projectData),
  })
}
