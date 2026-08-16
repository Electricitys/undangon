import { Media, Template } from '@/payload-types'
import { base64ToFileBuffer, extForMime } from '@/utils/base64-to-file-constructor'
import { generateId } from '@/utils/generate-id'
import { userCanManageContent } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { NotFound, PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import { assertNoHtmlStringsInPages, InvalidFragmentError } from '@repo/editor/blocks'
import { badRequest } from '@/utils/endpoint-responses'

const paramsSchema = z.object({
  id: z.string(),
})

const dataSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  slug: z.string().optional(),
  // `visibility` is deliberately absent: this is the editor's save path, and a
  // save must never change publish state. `PATCH /templates/publish/:id` owns
  // it. Zod strips the key, so an older client that still sends it gets a 200
  // and is simply ignored rather than a 400.
  category: z.string().optional(),
  /** The designer's chosen shop image, as an id. `null` clears it. */
  coverAsset: z.union([z.string(), z.number(), z.null()]).optional(),
  thumbnailAsset: z.string().optional(),
  assets: z.array(z.number()).optional(),
  data: z
    .object({
      title: z.string(),
      state: z.string(),
      dataSources: z.array(z.any()),
      pages: z.array(z.any()),
      fontFamilies: z.array(z.any()),
      symbols: z.array(z.any()),
      styles: z.array(z.any()),
    })
    .optional(),
  meta: z.object().optional(),
  tags: z.array(z.string()).optional(), // Correctly typed for your JSON flat string array schema
})

export const TemplatesUpdateByIdHandler: PayloadHandler = async (req) => {
  const { payload, routeParams, json, user } = req

  if (!user) {
    return Response.json(
      { errors: [{ message: 'You are not allowed to perform this action.' }] },
      { status: 403 },
    )
  }

  try {
    const raw = await json?.()
    const params = paramsSchema.parse(routeParams)
    const data = dataSchema.parse(raw)

    // A string `components` anywhere in the tree renders fine on the canvas and
    // 500s the published page, because GrapesJS parses it with `DOMParser` and
    // Node has none. Blocks have been guarded since the marketplace shipped;
    // templates never were, which left the same landmine armed on the larger
    // surface. Cheap to check, and the error names the offending node.
    if (data.data) assertNoHtmlStringsInPages(data.data.pages)

    const template = await payload.findByID({
      collection: 'templates',
      id: params.id,
    })

    const currentUser = authNormalize(user)?.user
    const allowed =
      currentUser &&
      (await userCanManageContent(payload, template, currentUser, req))
    if (!allowed)
      return Response.json(
        { errors: [{ message: 'You are not allowed to perform this action.' }] },
        { status: 403 },
      )

    let thumbnailAsset = template.thumbnailAsset as Media
    if (typeof data.thumbnailAsset !== 'undefined' && data.thumbnailAsset) {
      // Decode first: the extension follows the client's data-URL mime rather
      // than being hardcoded, so switching the editor's canvas format does not
      // leave a `.jpeg` name on WebP bytes.
      const fileAsset = base64ToFileBuffer(data.thumbnailAsset)
      const fileName = `${data.slug || template.slug}_thumbnail_${generateId()}.${extForMime(fileAsset.mimetype)}`

      if (thumbnailAsset) {
        thumbnailAsset = await payload.update({
          collection: 'media-thumbnails',
          id: thumbnailAsset.id,
          file: {
            data: fileAsset.buffer,
            mimetype: fileAsset.mimetype,
            name: thumbnailAsset.filename || fileName,
            size: fileAsset.size,
          },
          data: {
            tags: ['thumbnail', 'thumbnail-template', `thumbnail-${template?.id}`],
          },
        })
      } else {
        thumbnailAsset = await payload.create({
          collection: 'media-thumbnails',
          file: {
            data: fileAsset.buffer,
            mimetype: fileAsset.mimetype,
            name: fileName,
            size: fileAsset.size,
          },
          data: {
            alt: fileName,
            filename: fileName,
            tags: ['thumbnail', 'thumbnail-template', `thumbnail-${template?.id}`],
            focalX: 50,
            focalY: 0,
          },
        })
      }
    }

    // 1. Combine and map all top-level payload values to avoid wiping unpassed items
    const updateData: Partial<Template> = {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.slug !== undefined && { slug: data.slug }),
      ...(data.category !== undefined && { category: data.category as any }),
      // `null` clears the cover rather than meaning "unspecified", so this tests
      // `!== undefined` and must not be shortened to a truthy check.
      ...(data.coverAsset !== undefined && {
        coverAsset: data.coverAsset === null ? null : Number(data.coverAsset),
      }),
      ...(data.assets !== undefined && { assets: data.assets as any }),
      ...(data.data !== undefined && { data: data.data }),
      ...(data.meta !== undefined && { meta: data.meta }),
      ...(data.tags !== undefined && { tags: data.tags }), // Clean array of strings saved right to your JSON type field
      ...(thumbnailAsset && { thumbnailAsset: thumbnailAsset.id }),
    }

    // 2. Perform the update with the fully mapped data payload
    const updatedTemplate = await payload.update({
      collection: 'templates',
      id: template.id,
      data: updateData,
    })

    return Response.json(updatedTemplate as Template, {
      status: 200,
    })
  } catch (err) {
    console.error(err)
    if (err instanceof InvalidFragmentError) {
      // 400 with the path: this is a fixable authoring mistake, and whoever
      // wrote the tree — a designer, a script, or a generator — needs to know
      // which node to look at.
      return badRequest(err.message)
    }
    if (err instanceof ZodError) {
      return Response.json(
        {
          message: `Bad request: Validation Error`,
          errors: err.issues,
        },
        { status: 400 }, // Changed schema parameters failures from 500 to 400 Bad Request
      )
    } else if (err instanceof NotFound) {
      return Response.json(
        {
          message: err.message,
          errors: [
            {
              name: err.name,
              message: err.message,
              status: err.status,
              data: err.data,
            },
          ],
        },
        { status: 404 }, // Changed not found records from 500 to 404 Not Found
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
