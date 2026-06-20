import { Media, Template } from '@/payload-types'
import { base64ToFileBuffer } from '@/utils/base64-to-file-constructor'
import { generateId } from '@/utils/generate-id'
import { NotFound, PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'

const paramsSchema = z.object({
  id: z.string(),
})

const dataSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  slug: z.string().optional(),
  visibility: z.string().optional(),
  coverAsset: z.string().optional(),
  thumbnailAsset: z.string().optional(),
  assets: z.array(z.object()).optional(),
  data: z
    .object({
      dataSources: z.array(z.any()),
      pages: z.array(z.any()),
      symbols: z.array(z.any()),
      styles: z.array(z.any()),
    })
    .optional(),
  meta: z.object().optional(),
  tags: z.array(z.string()).optional(),
  owner: z.string().optional(),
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

    const template = await payload.findByID({
      collection: 'templates',
      id: params.id,
    })

    let thumbnailAsset = template.thumbnailAsset as Media
    if (typeof data.thumbnailAsset != 'undefined') {
      const fileName = `${template.slug}_thumbnail_${generateId()}.jpeg`
      const fileAsset = base64ToFileBuffer(data.thumbnailAsset)
      if (thumbnailAsset) {
        await payload.update({
          collection: 'media',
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
          collection: 'media',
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

    await payload.update({
      collection: 'templates',
      id: template.id,
      data: {
        data: data.data,
        assets: data.assets,
        thumbnailAsset: thumbnailAsset.id,
      },
    })

    return Response.json({} as Template, {
      status: 200,
    })
  } catch (err) {
    console.error(err)
    if (err instanceof ZodError) {
      return Response.json(
        {
          message: `Bad request: ${err.name}`,
          errors: err.issues,
        },
        { status: 500 },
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
        { status: 500 },
      )
    }
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [err],
      },
      { status: 500 },
    )
  }
}
