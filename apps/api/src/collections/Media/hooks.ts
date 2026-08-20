import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeOperationHook } from 'payload'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { VIDEO_MAX_BYTES } from './kinds'
import { isLottieFilename, LOTTIE_MIME, parseLottieUpload } from './lottie'

/**
 * Pins an asset to a space, with one exception the generic hook cannot know
 * about: platform-library assets belong to no team. Without this they would be
 * defaulted into the curating admin's personal team and vanish from the library.
 */
export const attachMediaTeam: CollectionBeforeChangeHook = async (args) => {
  if (args.data?.scope === 'platform') {
    args.data.team = null
    return args.data
  }
  return attachTeamBeforeChange(args)
}

/**
 * Files an audio upload under `kind: 'audio'`.
 *
 * The field's `defaultValue: 'photo'` is applied by the *field* beforeValidate
 * pass, which runs before this collection hook — so by the time we get here an
 * un-chosen `kind` is indistinguishable from an explicit 'photo'. Treating both
 * as unset is fine: a `.wav` is never a photo, and every other kind the caller
 * might have picked is left alone.
 */
export const deriveAudioKind: CollectionBeforeChangeHook = ({ data }) => {
  const isAudio = String(data.mimeType || '').startsWith('audio/')
  if (isAudio && (!data.kind || data.kind === 'photo')) data.kind = 'audio'
  return data
}

/**
 * Files a video upload under `kind: 'video'`, on the same reasoning as
 * `deriveAudioKind` above.
 */
export const deriveVideoKind: CollectionBeforeChangeHook = ({ data }) => {
  const isVideo = String(data.mimeType || '').startsWith('video/')
  if (isVideo && (!data.kind || data.kind === 'photo')) data.kind = 'video'
  return data
}

/**
 * Refuses a video larger than {@link VIDEO_MAX_BYTES}.
 *
 * ## Why a hook rather than `upload.filesizeLimit`
 *
 * That option is one number for the whole collection, and the whole collection
 * is mostly photographs — a limit low enough for video would reject a phone
 * photo, and one high enough for photos would let a 200 MB clip onto a disk
 * with no CDN in front of it. The cap is per-mime, so it has to be code.
 *
 * ## Why `beforeOperation`
 *
 * The same seam `normalizeLottieUpload` uses, and for the same reason: it is
 * the only place `req.file` exists *before* `generateFileData` has written
 * anything to disk. Refusing later would mean deleting a file that had already
 * been stored, and on the way there it would have been read into memory and
 * fingerprinted.
 *
 * ## Why the client check is not enough
 *
 * `asset-upload-zone.tsx` checks the same limit so the user hears about it
 * before spending their upload, but that is a *courtesy*. This collection is
 * also reachable with an API key, which never sees that component.
 */
export const enforceVideoSizeLimit: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== 'create') return args

  const file = req.file
  if (!file) return args
  if (!String(file.mimetype || '').startsWith('video/')) return args

  if (file.size > VIDEO_MAX_BYTES) {
    const limitMb = Math.round(VIDEO_MAX_BYTES / (1024 * 1024))
    const actualMb = (file.size / (1024 * 1024)).toFixed(1)
    throw new APIError(
      `Video uploads are limited to ${limitMb} MB. This file is ${actualMb} MB — compress it, or host it elsewhere and embed it.`,
      413,
    )
  }

  return args
}

/**
 * Files an animation upload under `kind: 'animation'`, on the same reasoning as
 * `deriveAudioKind` above: the field's `defaultValue: 'photo'` has already been
 * applied by the time a collection hook runs, so an un-chosen kind and an
 * explicit 'photo' are indistinguishable — and a Lottie is never a photo.
 */
export const deriveAnimationKind: CollectionBeforeChangeHook = ({ data }) => {
  const isAnimation = String(data.mimeType || '') === LOTTIE_MIME
  if (isAnimation && (!data.kind || data.kind === 'photo')) data.kind = 'animation'
  return data
}

/**
 * Turns a `.lottie` or `.json` upload into one canonical stored document, and
 * refuses anything that is not actually an animation.
 *
 * ## Why `beforeOperation`
 *
 * It runs *before* `generateFileData`, which is where Payload's own
 * `checkFileRestrictions` lives. So by the time the collection's `mimeTypes`
 * allowlist is consulted the file already **is** JSON — which is why
 * `Media.upload.mimeTypes` needs only `application/json` added and never has to
 * declare `application/zip`. Widening the collection to accept archives would
 * have opened zip upload to every caller as a side effect of supporting one
 * animation format.
 *
 * It is also the only seam that can rewrite `req.file`, which
 * `randomizeUploadFilename` below already relies on. Order matters between the
 * two: this one must run first, so the name is already `.json` when the other
 * randomises it.
 *
 * ## Why the mime type is pinned rather than trusted
 *
 * Payload sets `fileData.mimeType` from the client's own `Content-Type` for any
 * non-image, and `file-type` cannot sniff text formats. See the header of
 * `lottie.ts` — pinning it here is what stops `x.json` declared as `text/html`
 * being served as HTML from this origin.
 *
 * ## Why uploads are platform-scope only, for now
 *
 * An animation is a *curated* asset in this first version: an admin adds one to
 * the platform library and everyone can use it.
 *
 * **The role is checked here, explicitly.** Leaning on `Media.scope`'s
 * field-level `create: isAdminField` looked sufficient and is not: field access
 * runs *after* `beforeOperation`, so `args.data.scope` at this point is still
 * the raw request body. A normal user posting `scope: 'platform'` sailed through
 * the scope check, had the field stripped a moment later, and got their
 * animation stored as an ordinary team asset. Both conditions have to hold, and
 * the role is the one that actually decides.
 *
 * Opening this to customers and designers later means deleting this block — do
 * it once the parser above has seen real files.
 */
export const normalizeLottieUpload: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (operation !== 'create') return args

  const file = req.file
  if (!file?.name || !isLottieFilename(file.name)) return args

  if (!isAdmin(authNormalize(req.user)?.user?.roles)) {
    throw new APIError(
      'Animations are curated: only an administrator can add one to the platform library.',
      403,
      undefined,
      true,
    )
  }

  const scope = (args.data as { scope?: unknown } | undefined)?.scope
  if (scope !== 'platform') {
    throw new APIError(
      'Animations can only be added to the platform library.',
      403,
      undefined,
      true,
    )
  }

  const parsed = parseLottieUpload(file.data, file.name)
  if (!parsed.ok) throw new APIError(parsed.error, 400, undefined, true)

  file.data = parsed.data
  file.size = parsed.data.byteLength
  file.mimetype = LOTTIE_MIME
  file.name = `${path.basename(file.name, path.extname(file.name))}.json`

  return args
}

const RANDOM_TOKEN_BYTES = 9 // -> 12 base64url chars

/**
 * Rewrites an upload's filename to `<slug>-<random>.<ext>`.
 *
 * Asset *listing* is team-scoped, but the static-file route is deliberately open
 * (see `canReadMedia`) because public invitation pages are rendered
 * anonymously. That makes the URL itself the capability — so it must not be
 * guessable, and Payload otherwise keeps the user's original name verbatim
 * (`profile.jpg`). Existing files keep their names; this applies to new uploads.
 */
export const randomizeUploadFilename: CollectionBeforeOperationHook = ({
  args,
  operation,
  req,
}) => {
  if (operation !== 'create') return args

  const file = req.file
  if (!file?.name) return args

  const ext = path.extname(file.name)
  const base = path
    .basename(file.name, ext)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

  const token = randomBytes(RANDOM_TOKEN_BYTES).toString('base64url')
  file.name = `${base || 'asset'}-${token}${ext.toLowerCase()}`

  return args
}
