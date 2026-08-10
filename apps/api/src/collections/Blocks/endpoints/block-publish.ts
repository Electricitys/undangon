import z from 'zod'
import { createPublishHandler } from '@/utils/publish-doc-handler'
import {
  CONTENT_VISIBILITIES,
  resolveContentVisibility,
  type ContentVisibility,
} from '@/marketplace/visibility'

/**
 * Two callers, two vocabularies. The block editor's top bar knows only "published
 * or not"; the `/blocks` edit form knows all three states. Accepting both keeps
 * one endpoint — and therefore one rule — for every transition.
 */
const bodySchema = z
  .object({
    visibility: z.enum(CONTENT_VISIBILITIES).optional(),
    published: z.boolean().optional(),
  })
  .refine((body) => body.visibility !== undefined || body.published !== undefined, {
    message: 'Provide either `visibility` or `published`.',
  })

/**
 * `PATCH /api/blocks/publish/:id` — the only writer of `blocks.visibility`.
 *
 * Unpublishing a listed block is not blocked here, and that is deliberate:
 * `marketplaceWhere` requires `visibility: 'public'` *and* `listing.status:
 * 'listed'`, so making a block private pulls it from the shop immediately without
 * needing a second action or a status transition. Existing buyers keep their
 * licence and their already-inserted copies — a block is copied into the host
 * project on use, exactly like a template.
 */
export const BlockPublishHandler = createPublishHandler('blocks', bodySchema, (doc, body) => {
  const current = doc.visibility as ContentVisibility | undefined
  const visibility =
    body.visibility ?? resolveContentVisibility(body.published as boolean, current)

  return {
    update: current === visibility ? {} : { visibility },
    result: { id: doc.id, slug: doc.slug ?? null, visibility },
  }
})
