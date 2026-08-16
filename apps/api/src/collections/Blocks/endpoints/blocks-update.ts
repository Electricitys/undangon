import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import { assertValidFragment, InvalidFragmentError } from '@repo/editor/blocks'
import type { Block, Media } from '@/payload-types'
import { base64ToFileBuffer, extForMime } from '@/utils/base64-to-file-constructor'
import { generateId } from '@/utils/generate-id'
import { userCanManageContent } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { BLOCK_ROLES } from '../roles'

const paramsSchema = z.object({ id: z.string() })

/**
 * Each component must parse as an **object**, which is the zod-level half of the
 * no-HTML-strings invariant: `z.record` rejects a bare string outright, and
 * `assertValidFragment` below walks the nested tree that zod cannot see through
 * (`z.any()` on the values is what makes the schema open enough to carry every
 * registered component type's own keys).
 */
const componentSchema = z.record(z.string(), z.any())

const dataSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  slug: z.string().optional(),
  role: z.enum(BLOCK_ROLES).optional(),
  /** The designer's chosen shop image, as an id. `null` clears it. */
  coverAsset: z.union([z.string(), z.number(), z.null()]).optional(),
  /** Base64 canvas snapshot, turned into a `media-thumbnails` row below. */
  thumbnailAsset: z.string().optional(),
  // `visibility` is deliberately absent: this is the editor's save path, and a
  // save must never change publish state. `PATCH /blocks/publish/:id` owns it.
  // `listing` is absent for the same reason — `PATCH /blocks/listing/:id` owns
  // that, and the status field is admin-only besides.
  content: z
    .object({
      version: z.number().int().min(1),
      components: z.array(componentSchema),
      styles: z.array(z.any()).optional(),
      fontFamilies: z.array(z.any()).optional(),
      assets: z.array(z.any()).optional(),
    })
    .optional(),
  meta: z.object().optional(),
  tags: z.array(z.string()).optional(),
})

/**
 * `PATCH /api/blocks/update-block/:id` — the editor's save path for a block.
 *
 * Mirrors `templates-update` in shape, with one addition that carries the whole
 * feature: **the fragment is validated before it is stored**. A block whose
 * `components` is an HTML string renders fine in the canvas and 500s the published
 * page of every customer who later drops it in — and by then it is a support
 * incident spread across other people's invitations, not a bug in one document.
 * Refusing the write is the only point where the blast radius is still one
 * designer and one save.
 */
export const BlocksUpdateByIdHandler: PayloadHandler = async (req) => {
  const { payload, routeParams, json, user } = req

  if (!user) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)
    const data = dataSchema.parse(await json?.())

    const block = (await payload.findByID({
      collection: 'blocks',
      id: params.id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Block

    const currentUser = authNormalize(user)?.user
    const allowed =
      currentUser && (await userCanManageContent(payload, block, currentUser, req))
    if (!allowed) return forbidden()

    if (data.content) assertValidFragment(data.content)

    let thumbnailAsset = block.thumbnailAsset as Media | number | null | undefined
    if (data.thumbnailAsset) {
      // Decode first: the extension follows the client's data-URL mime rather
      // than being hardcoded, so switching the editor's canvas format does not
      // leave a `.jpeg` name on WebP bytes.
      const fileAsset = base64ToFileBuffer(data.thumbnailAsset)
      const fileName = `${data.slug || block.slug}_thumbnail_${generateId()}.${extForMime(fileAsset.mimetype)}`
      const tags = ['thumbnail', 'thumbnail-block', `thumbnail-block-${block.id}`]
      const existingId =
        typeof thumbnailAsset === 'object' ? thumbnailAsset?.id : thumbnailAsset

      thumbnailAsset = existingId
        ? await payload.update({
            collection: 'media-thumbnails',
            id: existingId,
            file: {
              data: fileAsset.buffer,
              mimetype: fileAsset.mimetype,
              name:
                (typeof block.thumbnailAsset === 'object' &&
                  block.thumbnailAsset?.filename) ||
                fileName,
              size: fileAsset.size,
            },
            data: { tags },
          })
        : await payload.create({
            collection: 'media-thumbnails',
            file: {
              data: fileAsset.buffer,
              mimetype: fileAsset.mimetype,
              name: fileName,
              size: fileAsset.size,
            },
            data: { alt: fileName, filename: fileName, tags, focalX: 50, focalY: 0 },
          })
    }

    const thumbnailId =
      typeof thumbnailAsset === 'object' ? thumbnailAsset?.id : thumbnailAsset

    const updated = await payload.update({
      collection: 'blocks',
      id: block.id,
      // Spread-if-present so a partial save never wipes a field it did not mention.
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.slug !== undefined && { slug: data.slug }),
        ...(data.role !== undefined && { role: data.role }),
        // `null` clears the cover rather than meaning "unspecified" — and it has
        // to be handled before `Number()`, which would turn it into 0.
        ...(data.coverAsset !== undefined && {
          coverAsset: data.coverAsset === null ? null : Number(data.coverAsset),
        }),
        ...(data.content !== undefined && { content: data.content }),
        ...(data.meta !== undefined && { meta: data.meta }),
        ...(data.tags !== undefined && { tags: data.tags }),
        ...(thumbnailId ? { thumbnailAsset: thumbnailId } : {}),
      },
      overrideAccess: true,
      req,
    })

    return Response.json(updated, { status: 200 })
  } catch (err) {
    if (err instanceof InvalidFragmentError) {
      // 400 with the path, because this is a fixable authoring mistake and the
      // designer needs to know which node to look at.
      return badRequest(err.message)
    }
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()

    // A quota rejection arrives as an `APIError` with its own status; pass it
    // through rather than flattening to a 500.
    const status = (err as { status?: number })?.status
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return Response.json(
        { message: (err as Error).message, errors: [{ message: (err as Error).message }] },
        { status },
      )
    }

    payload.logger.error({ err }, 'Failed to update a block')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
