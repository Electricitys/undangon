import { checkRBAC } from '@/utils/check-rbac'
import type { Access, CollectionConfig } from 'payload'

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
    if (id) {
      return user.id === id
    }
    // Read
    return {
      id: {
        equals: user.id,
      },
    }
  }
  return false
}

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  auth: true,
  access: {
    read: accessStrictByRole,
  },
  fields: [
    // Email added by default
    {
      name: 'username',
      type: 'text',
      unique: true,
      required: true,
      minLength: 3,
    },
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'avatarAsset',
      label: 'Avatar Asset',
      type: 'upload',
      relationTo: 'media',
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
      name: 'roles',
      type: 'select',
      options: [
        { label: 'SysAdmin', value: 'system-admin' },
        { label: 'Admin', value: 'admin' },
        { label: 'User', value: 'user' },
        { label: 'Designer', value: 'designer' },
      ],
      hasMany: true,
      defaultValue: ['user'],
    },
    {
      name: 'deletedAt',
      type: 'date',
    },
  ],
}
