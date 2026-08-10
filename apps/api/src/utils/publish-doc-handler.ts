import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError, type ZodType } from 'zod'
import { userCanManageContent } from './content-access'
import { authNormalize } from './user-normalize'

type PublishableCollection = 'invitations' | 'templates' | 'blocks' | 'block-packs'

const paramsSchema = z.object({ id: z.string() })

const forbidden = () =>
  Response.json(
    { errors: [{ message: 'You are not allowed to perform this action.' }] },
    { status: 403 },
  )

/** The minimal write a publish transition needs, plus what to hand back. */
type PublishResolution = {
  /** Field patch. Empty means "already in that state" — no write is issued. */
  update: Record<string, unknown>
  /** Compact response body. Deliberately not the whole document. */
  result: Record<string, unknown>
  context?: Record<string, unknown>
}

/**
 * Flips a document's publish flag, and only its publish flag.
 *
 * The editor's save endpoint round-trips the entire GrapesJS project (plus a
 * base64 thumbnail) on every write. Taking a page live must not cost that, and
 * must not depend on the caller's in-memory copy of the project being current —
 * publishing from the edit page while the editor is open in another tab is an
 * ordinary thing for a user to do.
 *
 * Auth, validation and error mapping are shared here so a publish endpoint
 * answers exactly like the update endpoint sitting next to it; each collection
 * supplies only its body schema and its transition rule.
 */
export const createPublishHandler = <TBody>(
  collection: PublishableCollection,
  bodySchema: ZodType<TBody>,
  resolve: (doc: Record<string, unknown>, body: TBody) => PublishResolution,
): PayloadHandler => {
  return async (req) => {
    const { payload, routeParams, json, user } = req

    // 403 rather than 401, matching the two update endpoints. An anonymous
    // caller and a non-member get the same answer on purpose.
    if (!user) return forbidden()

    try {
      const params = paramsSchema.parse(routeParams)
      const body = bodySchema.parse(await json?.())

      const doc = await payload.findByID({ collection, id: params.id })

      const currentUser = authNormalize(user)?.user
      const allowed =
        currentUser && (await userCanManageContent(payload, doc, currentUser, req))
      if (!allowed) return forbidden()

      const { update, result, context } = resolve(
        doc as unknown as Record<string, unknown>,
        body,
      )

      // A no-op publish (a double click, or the edit page re-submitting the
      // value it already shows) must not write: `versions.maxPerDoc` is 3 on
      // invitations, so two idle publishes would evict a real revision.
      if (Object.keys(update).length) {
        await payload.update({ collection, id: doc.id, data: update, context })
      }

      return Response.json(result, { status: 200 })
    } catch (err) {
      console.error(err)
      if (err instanceof ZodError) {
        return Response.json(
          { message: `Bad request: Validation Error`, errors: err.issues },
          { status: 400 },
        )
      } else if (err instanceof NotFound) {
        return Response.json(
          {
            message: err.message,
            errors: [
              { name: err.name, message: err.message, status: err.status, data: err.data },
            ],
          },
          { status: 404 },
        )
      }
      return Response.json(
        {
          message: 'Something went wrong',
          errors: [
            { message: err instanceof Error ? err.message : 'Unknown database execution error' },
          ],
        },
        { status: 500 },
      )
    }
  }
}
