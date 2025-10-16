import { Tag } from '@/payload-types'
import { generateId } from '@/utils/generate-id'
import { BasePayload } from 'payload'
import slugify from 'slugify'

export const createOrUpdateTags = async (payload: BasePayload, data: (Tag | number)[]) => {
  const tags = []
  for (let tag of data) {
    if (typeof tag === 'number') {
      const res = await payload.findByID({
        collection: 'tags',
        id: tag,
      })
      tags.push(tag)
    }
    if (typeof tag === 'object' && tag.name) {
      const t = tag as Pick<Tag, 'name' | 'slug'>
      const res = await payload.create({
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
  return tags
}
