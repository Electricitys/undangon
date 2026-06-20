import { generateId } from '@/utils/generate-id'
import type { Field } from 'payload'
import slugify from 'slugify'

export const SlugField = ({
  basedOn,
  unique,
  index,
}: {
  basedOn: string
  unique?: boolean
  index?: boolean
}): Field => {
  return {
    name: 'slug',
    type: 'text',
    hooks: {
      beforeChange: [
        async ({ value, data }) => {
          if (value) {
            return value
          }
          return slugify(`${data?.[basedOn]} ${generateId(4)}`, { lower: true })
        },
      ],
    },
    unique: unique,
    index: index,
  }
}
