import slugify from 'slugify'
import { generateId } from '@/utils/generate-id'
import { CollectionBeforeOperationHook, CollectionBeforeValidateHook } from 'payload'
import { Invitation, Tag } from '@/payload-types'

export const beforeOperationHook: CollectionBeforeOperationHook = async (props) => {
  const { operation, args } = props
  if (operation === 'create') {
    if (!args.data.slug) {
      args.data.slug = slugify(`${args.data.title} ${generateId(4)}`, { lower: true })
    }
  }
  if (operation === 'update') {
    const data = args.data as Partial<Invitation>
    if (data.tags) {
      const tags = []
      for (let tag of data.tags) {
        if (typeof tag === 'number') {
          const res = await props.req.payload.findByID({
            collection: 'tags',
            id: tag,
          })
          tags.push(tag)
        }
        if (typeof tag === 'object') {
          const t = tag as Pick<Tag, 'name' | 'slug'>
          const res = await props.req.payload.create({
            collection: 'tags',
            data: {
              name: t.name,
              slug: t.slug
                ? `${t.slug}_${generateId(4)}`
                : slugify(`${t.name} ${generateId(4)}`, { lower: true }),
            },
          })
          tags.push(res.id)
        }
      }
      data.tags = tags
    }
  }
  return args
}
