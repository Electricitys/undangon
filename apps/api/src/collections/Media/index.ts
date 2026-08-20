import type { CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { canCreateMedia, canManageMedia, canReadMedia, isAdminField } from './access'
import {
  attachMediaTeam,
  deriveAnimationKind,
  deriveAudioKind,
  deriveVideoKind,
  enforceVideoSizeLimit,
  normalizeLottieUpload,
  randomizeUploadFilename,
} from './hooks'
import { LOTTIE_MIME } from './lottie'
import { MEDIA_KINDS, MEDIA_SCOPES } from './kinds'
import { enforceStorageQuota } from '@/utils/quota-hooks'
import { OwnerField } from '@/fields/owner-field'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
    group: 'Assets',
    useAsTitle: 'alt',
    defaultColumns: ['alt', 'kind', 'scope', 'team', 'filesize'],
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
    /**
     * `application/json` is here for Lottie animations, and it is safe only
     * because `normalizeLottieUpload` gets there first: that hook runs in
     * `beforeOperation`, ahead of `generateFileData` and therefore ahead of
     * Payload's own `checkFileRestrictions`, and it replaces the request's file
     * with the re-serialised output of its own parser under a mime type it pins.
     * Nothing reaches storage through this entry that is not a validated Lottie.
     *
     * Archives are deliberately absent. A `.lottie` is a ZIP, but it has been
     * unpacked into JSON by the time this list is consulted — declaring
     * `application/zip` would have opened zip upload to every caller as a side
     * effect of supporting one animation format.
     */
    /**
     * `video/*` is capped at 10 MB by `enforceVideoSizeLimit`, which runs in
     * `beforeOperation` and therefore *ahead* of the check that consults this
     * list. The cap is not decoration: media is local disk on this container
     * with no object storage and no CDN, so every guest streams the whole file
     * from here. See `kinds.ts` and ADR 0025.
     */
    mimeTypes: ['image/*', 'audio/*', 'video/*', LOTTIE_MIME],
    /**
     * **This exists to strip camera metadata, not to resize.**
     *
     * Payload only routes a file through sharp when `fileHasAdjustments` is true —
     * which requires one of `resizeOptions`, `formatOptions`, `trimOptions` or
     * `constructorOptions` to be set — or when the type is animated (gif/webp/avif).
     * With none of them set, a JPEG or PNG original was stored **byte-for-byte as
     * uploaded**: a 5,227-byte fixture came back out at 5,227 bytes with its EXIF
     * intact, leaking the device model and, on a real phone photo, GPS coordinates
     * accurate to the doorstep — and that exact file is served to anyone holding the
     * invitation link, because the static route is deliberately open.
     *
     * Setting this makes sharp run, and sharp `.rotate()`s from EXIF and then drops
     * metadata unless `withMetadata` is set, which it deliberately is not. That is
     * what turns metadata stripping into a *control* rather than a browser-dependent
     * side effect of the client-side WebP conversion — which cannot cover an
     * API-key upload, and therefore could not be claimed on a public page. See
     * `/security`'s data-handling section and the ISO roadmap entry.
     *
     * **4096, not the client's 2048.** This is a runaway guard, not the compression
     * policy: the browser already caps customer uploads at 2048 and the platform
     * library at 2560, and a server cap below 2560 would silently re-downscale the
     * curated art an admin deliberately kept larger. `withoutEnlargement` means a
     * normal upload is resized not at all — only re-encoded.
     */
    resizeOptions: {
      width: 4096,
      height: 4096,
      fit: 'inside',
      withoutEnlargement: true,
    },
  },
  access: {
    read: canReadMedia,
    create: canCreateMedia,
    update: canManageMedia,
    delete: canManageMedia,
  },
  hooks: {
    // `normalizeLottieUpload` first: it rewrites the filename's extension, and
    // the randomiser must see the final one. `enforceVideoSizeLimit` before
    // both, because the cheapest thing to do with a file that is going to be
    // refused is refuse it before anything has parsed or renamed it.
    beforeOperation: [enforceVideoSizeLimit, normalizeLottieUpload, randomizeUploadFilename],
    // Quota last: `attachMediaTeam` decides which team (if any) is billed.
    beforeChange: [
      attachMediaTeam,
      deriveAudioKind,
      deriveVideoKind,
      deriveAnimationKind,
      enforceStorageQuota,
    ],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    OwnerField({ required: false }),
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
    {
      /**
       * A still frame of an `animation` row, and the only picture it has — a
       * Lottie is JSON, so Payload generates no `sizes` for it and the library
       * tile would otherwise render `<img src="….json">`.
       *
       * It is a `media-thumbnails` row rather than a `media` one for the same
       * reason `templates.thumbnailAsset` is: a machine-generated image must not
       * appear in the library the admin is curating.
       *
       * It is also what a published page shows while the player is loading, and
       * what it keeps showing if the player never loads at all — see
       * `packages/editor/src/lottie/`. Null on every other kind.
       */
      name: 'posterAsset',
      type: 'upload',
      relationTo: 'media-thumbnails',
    },
    TagsField(),
  ],
}
