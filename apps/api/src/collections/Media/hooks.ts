import path from 'node:path'
import { randomBytes } from 'node:crypto'
import type { CollectionBeforeChangeHook, CollectionBeforeOperationHook } from 'payload'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'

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
