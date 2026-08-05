import type { CollectionConfig } from 'payload'
import { canCreatePage, canDeletePage, canReadPage, canUpdatePage } from './access'
import { SlugField } from '@/fields/slug-field'
import { TagsField } from '@/fields/tags-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import { InvitationUpdateByIdHandler } from './endpoints/invitation-update'

export const Invitations: CollectionConfig = {
  slug: 'invitations',
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    maxPerDoc: 10,
    drafts: true,
  },
  access: {
    read: canReadPage,
    create: canCreatePage,
    update: canUpdatePage,
    delete: canDeletePage,
  },
  hooks: {
    beforeChange: [attachTeamBeforeChange],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    SlugField({ basedOn: 'title', unique: true, index: true }),
    {
      name: 'assets',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      defaultValue: [],
    },
    {
      name: 'thumbnailAsset',
      type: 'upload',
      relationTo: 'media-thumbnails',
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
    TagsField({ defaultValue: ['invitation'] }),
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: (props) => {
        const { user, req } = props
        return req.user?.id || user?.id
      },
    },
    {
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
    },
  ],
  endpoints: [
    {
      path: '/update-invitation/:id',
      handler: InvitationUpdateByIdHandler,
      method: 'patch',
    },
  ],
}
