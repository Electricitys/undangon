import type { Access, Where } from 'payload'
import { getUserTeamIds, getWritableTeamIds, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Guests are scoped by the `team` their invitation belongs to — denormalised onto
 * the row by `attachGuestTeam` precisely so these two rules can be one `where`
 * clause instead of a filter across a relationship.
 *
 * These are *not* `contentRead()` / `contentManage`: those carry a legacy
 * fallback for content created before teams existed (`team` missing + `owner`
 * matches). A guest row can never be in that state — the collection did not
 * exist then, and a guest has no `owner` of its own — so including the fallback
 * would mean any guest whose `team` failed to resolve became readable by
 * whoever's id happened to be in an `owner` column that isn't there. Same shape
 * as `teamScopedRead`, with the write side narrowed to seated members.
 */
export const canReadGuest: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getUserTeamIds(req, user.id)
  if (!teamIds.length) return false

  return { team: { in: teamIds } } satisfies Where
}

/**
 * Write access is the **seated** subset, matching `contentManage`.
 *
 * A member who lost their seat keeps seeing the guest list (they may have built
 * it) but stops editing it — the same read/write split the rest of the content
 * model uses, and the reason `getWritableTeamIds` exists.
 */
export const canManageGuest: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getWritableTeamIds(req, user.id)
  if (!teamIds.length) return false

  return { team: { in: teamIds } } satisfies Where
}

/** Any authenticated user may attempt a create; the hooks validate the invitation. */
export const canCreateGuest: Access = ({ req }) => Boolean(authNormalize(req.user)?.user)
