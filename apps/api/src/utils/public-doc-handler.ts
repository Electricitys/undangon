import type { PayloadHandler, PayloadRequest } from 'payload'
import { isVisibilityPublished } from '@/collections/Templates/visibility'
import { resolveTeamEntitlements } from './entitlements'
import { relId } from './rel-id'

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
  /**
   * Derived keys that are not columns — computed from the document rather than
   * copied off it. Kept separate from `extraFields` so the whitelist above
   * stays a literal list of published *fields*, and so a derived value can
   * never be shadowed by a same-named column someone adds later.
   */
  augment?: (
    doc: Record<string, unknown>,
    req: PayloadRequest,
  ) => Promise<Record<string, unknown>>,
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
      ...(augment ? await augment(doc, req) : {}),
    }

    return Response.json(publicDoc)
  }
}

/**
 * Whether the published page must carry the Undangon badge.
 *
 * Resolved from the *owning team's* plan, not the viewer's — the viewer is
 * anonymous. Computed server-side and shipped as a boolean so the renderer never
 * has to know what a plan is, and so a client cannot turn the badge off by
 * editing a request.
 *
 * Fails **closed**: if the team or its entitlements cannot be resolved, the badge
 * renders. A missing lookup should cost us a logo impression, not a paid feature.
 */
export const resolveWatermark = async (
  doc: Record<string, unknown>,
  req: PayloadRequest,
): Promise<{ watermark: boolean }> => {
  try {
    const entitlements = await resolveTeamEntitlements(req.payload, relId(doc.team), req)
    return { watermark: !entitlements.removeWatermark }
  } catch (err) {
    req.payload.logger.warn({ err }, 'Could not resolve watermark entitlement; defaulting to on')
    return { watermark: true }
  }
}

/**
 * The image a link preview should show: the chosen cover, else the canvas
 * snapshot. Same precedence as everywhere else — see
 * `apps/api/src/marketplace/projection.ts`.
 *
 * Emitted as a bare relative path rather than the populated upload, because the
 * whitelist this feeds exists to keep `owner`, `team` and the rest of a `Media`
 * row out of an anonymous response. A URL is all a link preview needs.
 *
 * Note the image is not a secret and does not have to be: an invitation is
 * unlisted, not private, and this is the picture its owner is pasting into a
 * chat. No guest data is involved, so a `?to=` link and a bare link share one.
 */
export const resolveShareImage = (
  doc: Record<string, unknown>,
): { shareImageUrl: string | null } => {
  const pathOf = (asset: unknown): string | null => {
    if (!asset || typeof asset !== 'object') return null
    const media = asset as { url?: string | null; thumbnailURL?: string | null }
    return media.url ?? media.thumbnailURL ?? null
  }

  return { shareImageUrl: pathOf(doc.coverAsset) ?? pathOf(doc.thumbnailAsset) }
}

/** An invitation goes live when the editor publishes it (`data.state`). */
export const isInvitationPublished = (doc: Record<string, unknown>): boolean =>
  (doc.data as { state?: string } | undefined)?.state === 'production'

/** A template is reachable publicly unless it is explicitly private. */
export const isTemplatePublished = (doc: Record<string, unknown>): boolean =>
  isVisibilityPublished(doc.visibility as string | null | undefined)
