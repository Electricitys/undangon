/**
 * Event categories a template can belong to — the closed enum behind
 * `templates.category`.
 *
 * This is the canonical list. `apps/web/components/constants.ts` mirrors it with
 * display labels (the same hand-mirroring pattern `ROLE_OPTIONS` uses for
 * `users.roles`), and the generated `Template['category']` union in
 * `payload-types.ts` keeps both honest at compile time.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum
 * types, and there are two of them (`templates` and `_templates_v`).
 */
export const TEMPLATE_CATEGORIES = [
  'wedding',
  'engagement',
  'birthday',
  'baby',
  'graduation',
  'thanksgiving',
  'corporate',
  'other',
] as const

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]
