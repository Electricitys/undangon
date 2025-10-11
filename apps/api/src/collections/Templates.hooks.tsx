import { generateId } from '@/utils/generate-id'
import {
  CollectionAfterOperationHook,
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
} from 'payload'
import slugify from 'slugify'

export const beforeOperationHook: CollectionBeforeOperationHook = async (props) => {
  const { operation, args } = props
  if (operation === 'create') {
    if (!args.data.slug) {
      args.data.slug = slugify(`${args.data.title} ${generateId(4)}`, { lower: true })
    }
  }
  return args
}
