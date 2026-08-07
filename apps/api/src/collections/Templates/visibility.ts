/**
 * How reachable a template is — the closed enum behind `templates.visibility`.
 *
 * Canonical list, mirrored with labels in `apps/web/components/constants.ts`, the
 * same way `TEMPLATE_CATEGORIES` is. `visibility` is the *only* authority on
 * whether a template is publicly reachable: the public endpoint, `/catalog` and
 * `contentRead({ allowPublic: true })` all read this column. A template's
 * `data.state` is editor decoration and is deliberately not kept in step.
 */
export const TEMPLATE_VISIBILITIES = ['private', 'public', 'unlisted'] as const

export type TemplateVisibility = (typeof TEMPLATE_VISIBILITIES)[number]

/** Reachable by URL unless private. Only `public` is *listed* in the catalog. */
export const isVisibilityPublished = (
  visibility?: TemplateVisibility | string | null,
): boolean => visibility === 'public' || visibility === 'unlisted'

/**
 * The editor's Publish button is binary; `visibility` is not.
 *
 * Publishing a template that is already `unlisted` keeps it unlisted — it is
 * already reachable by link, and promoting it to `public` would drop it into the
 * customer catalog, a bigger step that deserves the explicit confirmation on the
 * edit page. Unpublishing always means `private`.
 *
 * The asymmetry is deliberate and lossy: unlisted → unpublish → publish lands on
 * `public`, because a two-state toggle cannot restore a third state and there is
 * no column remembering the previous one. The edit page's select is the way back.
 */
export const resolveTemplateVisibility = (
  published: boolean,
  current?: TemplateVisibility | string | null,
): TemplateVisibility =>
  published ? (current === 'unlisted' ? 'unlisted' : 'public') : 'private'
