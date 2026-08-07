import z from 'zod'
import { createPublishHandler } from '@/utils/publish-doc-handler'

const bodySchema = z.object({ published: z.boolean() })

/**
 * `PATCH /api/invitations/publish/:id` — `{ published: boolean }`
 *
 * `data.state` is the invitation's publish flag (`isInvitationPublished`), and
 * this handler is the only writer allowed to move it — `invitationStateBeforeChange`
 * pins it on every other path, including the editor's save.
 */
export const InvitationPublishHandler = createPublishHandler(
  'invitations',
  bodySchema,
  (doc, { published }) => {
    const project = (doc.data ?? {}) as Record<string, unknown>
    const state = published ? 'production' : 'draft'

    return {
      // Merge, never replace: `data` is the whole GrapesJS project and this
      // endpoint owns exactly one key of it.
      update: project.state === state ? {} : { data: { ...project, state } },
      context: { allowInvitationStateChange: true },
      result: { id: doc.id, slug: doc.slug ?? null, state, published },
    }
  },
)
