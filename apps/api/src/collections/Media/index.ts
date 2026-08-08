import type { CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { canCreateMedia, canManageMedia, canReadMedia, isAdminField } from './access'
import { attachMediaTeam, deriveAudioKind, randomizeUploadFilename } from './hooks'
import { MEDIA_KINDS, MEDIA_SCOPES } from './kinds'
import { enforceStorageQuota } from '@/utils/quota-hooks'

export const Media: CollectionConfig = {
  slug: 'media',
  upload: {
    staticDir: 'media',
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'top',
      },
      {
        name: 'card',
        width: 768,
        height: 1024,
        position: 'top',
      },
      {
        name: 'tablet',
        width: 1024,
        height: undefined,
        position: 'top',
      },
    ],
    adminThumbnail: 'thumbnail',
    mimeTypes: ['image/*', 'audio/*'],
  },
  access: {
    read: canReadMedia,
    create: canCreateMedia,
    update: canManageMedia,
    delete: canManageMedia,
  },
  hooks: {
    beforeOperation: [randomizeUploadFilename],
    // Quota last: `attachMediaTeam` decides which team (if any) is billed.
    beforeChange: [attachMediaTeam, deriveAudioKind, enforceStorageQuota],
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
    {
      // The space this asset belongs to. A personal team makes it private to its
      // uploader; a shared team makes it visible to every member. Null only for
      // platform-library rows and pre-team legacy uploads.
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
    },
    {
      // Field-level access, not a hook: it stops a normal user promoting their
      // own upload into the platform library just by putting `scope` in the
      // request body, without needing to guess at every write path.
      name: 'scope',
      type: 'select',
      options: [...MEDIA_SCOPES],
      defaultValue: 'team',
      index: true,
      access: {
        create: isAdminField,
        update: isAdminField,
      },
    },
    {
      name: 'kind',
      type: 'select',
      options: [...MEDIA_KINDS],
      defaultValue: 'photo',
      index: true,
    },
    TagsField(),
  ],
}
