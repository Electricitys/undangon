import type { Access, CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { OwnerField } from '@/fields/owner-field'

/**
 * Machine-generated canvas thumbnails for templates, invitations and blocks —
 * written by the `update-template` / `update-invitation` / `update-block`
 * endpoints, never by a user directly. Kept separate from `media` on purpose:
 * these are derived artefacts, they must not show up in the asset library, and
 * they do not count against a team's storage quota. A *chosen* cover image is
 * an ordinary `media` upload and does count.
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
  // "Thumbnails" — the group heading already supplies "Assets", and the auto-title
  // "Media Thumbnails" reads as a variant of `media` rather than a separate thing.
  labels: { singular: 'Thumbnail', plural: 'Thumbnails' },
  admin: {
    group: 'Assets',
    useAsTitle: 'alt',
    defaultColumns: ['alt', 'owner', 'createdAt'],
    description:
      'Machine-generated canvas snapshots, written only by the editor save endpoints. Derived — not part of the asset library.',
  },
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
    OwnerField({ required: false }),
    TagsField(),
  ],
}
