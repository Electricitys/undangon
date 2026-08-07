import type { Access, CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Machine-generated canvas thumbnails for templates and invitations — written by
 * the `update-template` / `update-invitation` endpoints, never by a user
 * directly. Kept separate from `media` on purpose: these are derived artefacts
 * and must not show up in the asset library.
 *
 * They are still *read* anonymously (the catalog and public pages render them),
 * so the static-file branch mirrors `canReadMedia`.
 */
const canReadThumbnail: Access = ({ req, isReadingStaticFile }) => {
  if (isReadingStaticFile) return true
  return Boolean(authNormalize(req.user)?.user)
}

/** Only the owning user or an admin may replace or remove a thumbnail. */
const canManageThumbnail: Access = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  return { owner: { equals: user.id } }
}

export const MediaThumbnails: CollectionConfig = {
  slug: 'media-thumbnails',
  upload: {
    staticDir: 'media',
    imageSizes: [
      {
        name: 'thumbnail',
        width: 400,
        height: 300,
        position: 'top',
      },
    ],
    adminThumbnail: 'thumbnail',
    mimeTypes: ['image/*'],
  },
  access: {
    read: canReadThumbnail,
    create: ({ req }) => Boolean(authNormalize(req.user)?.user),
    update: canManageThumbnail,
    delete: canManageThumbnail,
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
    TagsField(),
  ],
}
