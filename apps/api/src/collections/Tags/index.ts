import type { CollectionConfig } from 'payload'
import { tagsSyncHandler } from './endpoints/sync-tags'

export const Tags: CollectionConfig = {
  slug: 'tags',
  admin: {
    useAsTitle: 'name',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      required: true,
      index: true,
    },
  ],
  endpoints: [
    {
      path: '/sync-distinct-tags',
      method: 'get',
      handler: tagsSyncHandler,
    },
  ],
}
