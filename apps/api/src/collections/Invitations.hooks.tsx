import slugify from 'slugify'
import { generateId } from '@/utils/generate-id'
import { CollectionBeforeOperationHook } from 'payload'
import { Invitation, Tag } from '@/payload-types'
import { createOrUpdateTags } from './Tags.hooks'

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
      data.tags = await createOrUpdateTags(props.req.payload, data.tags)
    }
    console.log(data.tags)
  }
  return args
}
