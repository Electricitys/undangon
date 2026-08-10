/**
 * What part of an invitation a block *is* — the closed enum behind `blocks.role`.
 *
 * This is the taxonomy the editor's block library groups by, so it has to be a
 * closed enum rather than a `tags` entry: tags are an unconstrained JSONB array
 * already overloaded with plumbing values ('block', 'thumbnail-<id>'), and a
 * marketplace where twelve designers invent twelve spellings of "footer" is a
 * library nobody can browse. Style and mood live in `tags`, where open vocabulary
 * belongs; structural role lives here, where it can be indexed and filtered.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum
 * types, and the versioned `_blocks_v` mirror carries a second copy. Mirrored with
 * display labels in `apps/web/components/constants.ts`.
 */
export const BLOCK_ROLES = [
  'cover',
  'header',
  'hero',
  'story',
  'gallery',
  'agenda',
  'location',
  'rsvp',
  'wishes',
  'gift',
  'countdown',
  'quote',
  'footer',
  'divider',
  'other',
] as const

export type BlockRole = (typeof BLOCK_ROLES)[number]

/**
 * Display order in the library panel, which is *not* alphabetical: a block
 * library reads best in the order sections appear on the page, so a designer
 * scanning for "the bit after the cover" finds it where they expect. `other`
 * is pinned last regardless.
 */
export const BLOCK_ROLE_ORDER: readonly BlockRole[] = BLOCK_ROLES
