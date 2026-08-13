import type { Access, CollectionConfig } from 'payload'
import { tagsSyncHandler } from './endpoints/sync-tags'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

const isAuthenticated: Access = ({ req }) => Boolean(authNormalize(req.user)?.user)
const isAdminUser: Access = ({ req }) => isAdmin(authNormalize(req.user)?.user?.roles)

export const Tags: CollectionConfig = {
  slug: 'tags',
  admin: {
    group: 'Content',
    useAsTitle: 'name',
  },
  // Tags are a global vocabulary, not owned content: everyone signed in reads
  // them (the asset/template filters need the full list), but only admins can
  // rename or remove one, since a tag is shared across every team. Auto-creation
  // from `TagsField` goes through the Local API and bypasses `create` anyway.
  access: {
    read: isAuthenticated,
    create: isAuthenticated,
    update: isAdminUser,
    delete: isAdminUser,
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
