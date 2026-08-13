import type { CollectionConfig } from 'payload'

export const Keys: CollectionConfig = {
  slug: 'keys',
  admin: {
    group: 'Accounts & access',
    useAsTitle: 'name',
    defaultColumns: ['name', 'owner', 'isDeleted', 'createdAt'],
    description:
      'Service credentials. A key is a row — named, owned, and revocable without touching the account it acts as.',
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
