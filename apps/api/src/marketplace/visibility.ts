/**
 * How reachable a piece of authored content is — the closed enum behind
 * `templates.visibility` and `blocks.visibility`.
 *
 * Shared because the rule is identical and must stay identical: `visibility` is
 * the *only* authority on whether a row is publicly reachable, read by the public
 * endpoints, the catalog, the library feed and `contentRead({ allowPublic: true })`.
 * A project's `data.state` is editor decoration and is deliberately not kept in
 * step.
 *
 * Mirrored with display labels in `apps/web/components/constants.ts`.
 */
export const CONTENT_VISIBILITIES = ['private', 'public', 'unlisted'] as const

export type ContentVisibility = (typeof CONTENT_VISIBILITIES)[number]

/** Reachable by URL unless private. Only `public` is *listed* anywhere. */
export const isVisibilityPublished = (
  visibility?: ContentVisibility | string | null,
): boolean => visibility === 'public' || visibility === 'unlisted'

/**
 * The editor's Publish button is binary; `visibility` is not.
 *
 * Publishing something already `unlisted` keeps it unlisted — it is already
 * reachable by link, and promoting it to `public` would drop it into a browsable
 * surface, a bigger step that deserves an explicit confirmation on the edit page.
 * Unpublishing always means `private`.
 *
 * The asymmetry is deliberate and lossy: unlisted → unpublish → publish lands on
 * `public`, because a two-state toggle cannot restore a third state and there is
 * no column remembering the previous one. The edit page's select is the way back.
 */
export const resolveContentVisibility = (
  published: boolean,
  current?: ContentVisibility | string | null,
): ContentVisibility =>
  published ? (current === 'unlisted' ? 'unlisted' : 'public') : 'private'
