import slugify from 'slugify'
import { generateId } from '@/utils/generate-id'
import { CollectionBeforeOperationHook, CollectionBeforeValidateHook } from 'payload'

export const beforeOperationHook: CollectionBeforeOperationHook = async (props) => {
  const { operation, args } = props
  if (operation === 'create') {
    if (!args.data.slug) {
      args.data.slug = slugify(`${args.data.title} ${generateId(4)}`, { lower: true })
    }
  }
  return args
}
