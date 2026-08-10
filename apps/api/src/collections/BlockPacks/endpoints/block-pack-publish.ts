import z from 'zod'
import { createPublishHandler } from '@/utils/publish-doc-handler'
import {
  CONTENT_VISIBILITIES,
  resolveContentVisibility,
  type ContentVisibility,
} from '@/marketplace/visibility'

const bodySchema = z
  .object({
    visibility: z.enum(CONTENT_VISIBILITIES).optional(),
    published: z.boolean().optional(),
  })
  .refine((body) => body.visibility !== undefined || body.published !== undefined, {
    message: 'Provide either `visibility` or `published`.',
  })

/** `PATCH /api/block-packs/publish/:id` — the only writer of the visibility column. */
export const BlockPackPublishHandler = createPublishHandler(
  'block-packs',
  bodySchema,
  (doc, body) => {
    const current = doc.visibility as ContentVisibility | undefined
    const visibility =
      body.visibility ?? resolveContentVisibility(body.published as boolean, current)

    return {
      update: current === visibility ? {} : { visibility },
      result: { id: doc.id, slug: doc.slug ?? null, visibility },
    }
  },
)
