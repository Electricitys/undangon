/**
 * What an asset *is*, independent of who owns it — the closed enum behind
 * `media.kind`. It drives the sub-filters on the platform Library tab, which is
 * why it is indexed and closed rather than another `tags` entry: tags are an
 * unconstrained JSONB array already overloaded with plumbing values
 * ('thumbnail', 'thumbnail-<id>'), so they cannot be enforced or filtered
 * cheaply. Same reasoning as `templates.category`.
 *
 * Mirrored with display labels in `apps/web/components/asset-library/types.ts`.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum types.
 */
export const MEDIA_KINDS = [
  'photo',
  'illustration',
  'icon',
  'shape',
  'sticker',
  'background',
  'audio',
  /**
   * A self-hosted video, capped hard at {@link VIDEO_MAX_BYTES}.
   *
   * Like `audio` and unlike every other kind it is not an image, so it has no
   * `sizes` and nothing about it goes through sharp. It is the only kind whose
   * *size* is policy rather than incident — see `hooks.ts` and ADR 0025 for why
   * the cap is the whole reason this kind can exist at all on local disk with no
   * CDN in front of it.
   */
  'video',
  /**
   * A Lottie animation, always stored as a normalised JSON document — see
   * `lottie.ts`. Unlike every other kind it is not an image, so it has no
   * `sizes` and its library tile and published-page fallback both come from
   * `posterAsset`.
   */
  'animation',
] as const

export type MediaKind = (typeof MEDIA_KINDS)[number]

/**
 * Where an asset lives. Private vs. team-shared is *not* here — that falls out
 * of which `team` the asset belongs to (personal vs. shared), so there is only
 * one axis left: is this a team's own asset, or the platform's shared library?
 */
export const MEDIA_SCOPES = ['team', 'platform'] as const

export type MediaScope = (typeof MEDIA_SCOPES)[number]

/**
 * The ceiling on a single video upload, in bytes.
 *
 * **10 MB, and the number is the feature.** Video is delivered from the API
 * container's own disk with no object storage and no CDN, so every guest who
 * opens an invitation streams the whole file from that one box — 100 guests is
 * 100 × the file. The cap is what keeps that arithmetic survivable, and what
 * keeps one clip from being a fifth of the Free tier's entire 50 MB allowance
 * rather than twice it. See ADR 0025 for the objections it answers and the two
 * it does not.
 *
 * It lives here, beside the kind, because they are the same decision: this kind
 * exists *because* there is a cap.
 */
export const VIDEO_MAX_BYTES = 10 * 1024 * 1024
