import type { PayloadHandler } from 'payload'
import { isVisibilityPublished } from '@/collections/Templates/visibility'

type PublicCollection = 'invitations' | 'templates'

/** Fields safe to hand to an anonymous visitor — enough to render the page. */
type PublicDoc = {
  id: number | string
  title?: string | null
  description?: string | null
  slug?: string | null
  data?: unknown
  contentValues?: unknown
  updatedAt?: string
}

/**
 * Serves a **single published document by slug, with no credentials**.
 *
 * Public pages (`/i/[slug]`, `/t/[slug]`) render for anonymous visitors, so they
 * previously authenticated with a service API key whose user happened to be an
 * admin — meaning an SSRF or a leaked env var handed over the whole API. This
 * endpoint removes that credential from the web runtime.
 *
 * Deliberately by-slug only: there is no list form, so it cannot be used to
 * enumerate other people's invitations. Unpublished documents 404 rather than
 * 403, so the endpoint does not confirm whether a slug exists.
 */
export const createPublicDocHandler = (
  collection: PublicCollection,
  isPublished: (doc: Record<string, unknown>) => boolean,
  /**
   * Extra whitelisted keys, for fields only one collection has. Opt-in so
   * templates do not grow a meaningless `contentValues` key — and so adding a
   * field to a collection is a deliberate decision to publish it, not a
   * side effect.
   */
  extraFields: readonly string[] = [],
): PayloadHandler => {
  return async (req) => {
    const slug = req.routeParams?.slug

    if (typeof slug !== 'string' || !slug) {
      return Response.json({ errors: [{ message: 'A slug is required.' }] }, { status: 400 })
    }

    const found = await req.payload.find({
      collection,
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 1,
      // Intentional: access control is expressed by `isPublished` below, since
      // the caller is anonymous by design.
      overrideAccess: true,
      req,
    })

    const doc = found.docs[0] as unknown as Record<string, unknown> | undefined

    if (!doc || !isPublished(doc)) {
      return Response.json({ errors: [{ message: 'Not found' }] }, { status: 404 })
    }

    // Whitelist the response — never leak owner, team, meta or asset wiring.
    const publicDoc: PublicDoc = {
      id: doc.id as number,
      title: (doc.title as string) ?? null,
      description: (doc.description as string) ?? null,
      slug: (doc.slug as string) ?? null,
      data: doc.data,
      updatedAt: doc.updatedAt as string,
      ...Object.fromEntries(extraFields.map((key) => [key, doc[key] ?? null])),
    }

    return Response.json(publicDoc)
  }
}

/** An invitation goes live when the editor publishes it (`data.state`). */
export const isInvitationPublished = (doc: Record<string, unknown>): boolean =>
  (doc.data as { state?: string } | undefined)?.state === 'production'

/** A template is reachable publicly unless it is explicitly private. */
export const isTemplatePublished = (doc: Record<string, unknown>): boolean =>
  isVisibilityPublished(doc.visibility as string | null | undefined)
