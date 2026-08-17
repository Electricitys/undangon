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
