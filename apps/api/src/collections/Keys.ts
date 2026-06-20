import type { CollectionConfig } from 'payload'

export const Keys: CollectionConfig = {
  slug: 'keys',
  admin: {
    useAsTitle: 'name',
  },
  auth: {
    useAPIKey: true,
    disableLocalStrategy: true,
  },
  fields: [
    {
      saveToJWT: true,
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'meta',
      type: 'json',
    },
    {
      name: 'isDeleted',
      type: 'checkbox',
    },
    {
      name: 'deletedAt',
      type: 'date',
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
    },
  ],
}
