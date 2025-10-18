import { Media, Template } from '@/payload-types'
import { CollectionBeforeOperationHook } from 'payload'
import { createOrUpdateTags } from './Tags.hooks'

export const beforeOperationHook: CollectionBeforeOperationHook = async (props) => {
  const { operation, args } = props
  if (['create', 'update'].indexOf(operation) > -1) {
    console.log('MEDIA OPERATION', operation, args.data)
    const data = args.data as Partial<Media>
    if (data.tags) {
      data.tags = await createOrUpdateTags(props.req.payload, data.tags)
    }
  }
  return args
}
