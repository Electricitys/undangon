import type { CollectionBeforeChangeHook } from 'payload'

/**
 * Pins `data.state` so exactly one caller can move it.
 *
 * An invitation's publish flag lives inside a JSON blob that several callers
 * overwrite wholesale, which made it everybody's and therefore nobody's:
 *
 * - **create** always starts as a draft. Invitations are made by snapshotting a
 *   template's project verbatim, and a published template's project carries
 *   `state: 'production'` — so without this, every invitation started from a
 *   public template was live at `/i/[slug]` before the customer had typed a name
 *   into it.
 * - **update** keeps whatever is stored. The editor PATCHes the whole project
 *   with the `state` it read at load, which goes stale the moment someone
 *   publishes from the edit page in another tab — and a save silently taking a
 *   live invitation offline is the worst version of this bug.
 *
 * `PATCH /invitations/publish/:id` opts out through `req.context`, which cannot
 * be set over HTTP — the same escape hatch `allowPersonalTeamDelete` uses on
 * `Teams`.
 */
export const invitationStateBeforeChange: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  if (req.context?.allowInvitationStateChange) return data
  // Nothing to pin when the write doesn't carry the project at all.
  if (operation !== 'create' && data.data === undefined) return data

  const project = (data.data ?? {}) as Record<string, unknown>
  const state =
    operation === 'create'
      ? 'draft'
      : ((originalDoc?.data as { state?: string } | undefined)?.state ?? 'draft')

  if (project.state === state) return data
  return { ...data, data: { ...project, state } }
}
