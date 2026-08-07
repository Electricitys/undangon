import z from 'zod'
import { createPublishHandler } from '@/utils/publish-doc-handler'
import {
  TEMPLATE_VISIBILITIES,
  resolveTemplateVisibility,
  type TemplateVisibility,
} from '../visibility'

/**
 * Two callers, two vocabularies. The editor's top bar knows only "published or
 * not"; the edit page's select knows all three states. Accepting both keeps one
 * endpoint — and therefore one rule — for every transition.
 */
const bodySchema = z
  .object({
    visibility: z.enum(TEMPLATE_VISIBILITIES).optional(),
    published: z.boolean().optional(),
  })
  .refine((body) => body.visibility !== undefined || body.published !== undefined, {
    message: 'Provide either `visibility` or `published`.',
  })

/** `PATCH /api/templates/publish/:id` */
export const TemplatePublishHandler = createPublishHandler(
  'templates',
  bodySchema,
  (doc, body) => {
    const current = doc.visibility as TemplateVisibility | undefined
    const visibility =
      body.visibility ?? resolveTemplateVisibility(body.published as boolean, current)

    return {
      update: current === visibility ? {} : { visibility },
      // `data.state` is deliberately untouched. Nothing server-side reads a
      // template's `data.state` — `visibility` gates the public route, the
      // catalog and `contentRead`. The editor derives its badge from
      // `visibility` too (see `ResourceEditor`), so syncing a decorative copy
      // into the project JSON would buy a needless rewrite of the whole blob
      // and a second thing to keep in step.
      result: { id: doc.id, slug: doc.slug ?? null, visibility },
    }
  },
)
