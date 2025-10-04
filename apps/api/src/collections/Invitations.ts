import type { CollectionConfig } from 'payload'

export const Invitations: CollectionConfig = {
  slug: 'invitations',
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    maxPerDoc: 10,
    drafts: true,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'slug',
      type: 'text',
      unique: true,
      required: true,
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
