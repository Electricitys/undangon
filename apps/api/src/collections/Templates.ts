import type { Access, CollectionConfig } from 'payload'
import { beforeOperationHook } from './Templates.hooks'
import { checkRBAC } from '@/utils/check-rbac'

const accessStrictByRole: Access = (props) => {
  const user = props.req.user
  const id = props.id
  const data = props.data
  if (!user) return false

  if (checkRBAC(user.roles || [], ['admin'])) {
    return true
  }
  if (checkRBAC(user.roles || [], ['user', 'designer'])) {
    if (id && data) {
      // Patch
      return true
    }
    // Read
    return {
      owner: {
        equals: user.id,
      },
    }
  }
  return false
}

export const Templates: CollectionConfig = {
  slug: 'templates',
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    maxPerDoc: 10,
  },
  access: {
    update: accessStrictByRole,
    delete: accessStrictByRole,
    create: accessStrictByRole,
    read: accessStrictByRole,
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
      name: 'assets',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      defaultValue: [],
    },
    {
      name: 'data',
      type: 'json',
      defaultValue: {},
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
  hooks: {
    beforeOperation: [beforeOperationHook],
  },
}
