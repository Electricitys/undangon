import type { CollectionConfig } from 'payload'
import { blocksDataJSONSchema } from './Blocks.schema'

export const Blocks: CollectionConfig = {
  slug: 'blocks',
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    maxPerDoc: 10,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'description',
      type: 'text',
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      index: true,
    },
    {
      name: 'visibility',
      type: 'select',
      options: ['private', 'public', 'unlisted'],
      defaultValue: 'private',
    },
    {
      name: 'coverAsset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'thumbnailAsset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'content',
      type: 'json',
      defaultValue: {},
      jsonSchema: blocksDataJSONSchema,
    },
    {
      name: 'meta',
      type: 'json',
      defaultValue: {},
    },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
      hasMany: true,
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: (props) => {
        const { user, req } = props
        return req.user?.id || user?.id
      },
    },
  ],
}
