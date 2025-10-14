import { checkRBAC } from '@/utils/check-rbac'
import type { Access, CollectionConfig } from 'payload'
import { canReadPage } from './Media.access'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: canReadPage,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: false,
      defaultValue: (props) => {
        const { user, req } = props
        return req.user?.id || user?.id
      },
    },
  ],
  upload: true,
}
