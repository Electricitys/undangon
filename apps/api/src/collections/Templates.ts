import type { CollectionConfig } from 'payload'

export const Templates: CollectionConfig = {
  slug: 'templates',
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
      required: true,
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
      name: 'assets',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'data',
      type: 'json',
    },
    {
      name: 'meta',
      type: 'json',
    },
    {
      name: 'tags',
      type: 'relationship',
      relationTo: 'tags',
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
    },
  ],
}
