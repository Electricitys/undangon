/**
 * The things that can be sold.
 *
 * One vocabulary shared by the licence key, the order types and the public shop's
 * type facet, so a fourth kind cannot be added to one of those and forgotten in the
 * other two. The strings are stable identifiers — they appear inside
 * `licenses.licenseKey` (`team:<t>:<kind>:<id>`) and in `/marketplace?type=`, so
 * renaming one is a data migration, not a refactor.
 */
export const MARKETPLACE_KINDS = ['template', 'block', 'block-pack'] as const

export type MarketplaceKind = (typeof MARKETPLACE_KINDS)[number]

/** The collection each kind lives in. */
export const KIND_COLLECTIONS = {
  template: 'templates',
  block: 'blocks',
  'block-pack': 'block-packs',
} as const satisfies Record<MarketplaceKind, string>

/** Singular label used in reviewer-facing copy and validation messages. */
export const KIND_LABELS = {
  template: 'template',
  block: 'block',
  'block-pack': 'block pack',
} as const satisfies Record<MarketplaceKind, string>
