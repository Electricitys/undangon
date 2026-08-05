import type { CollectionBeforeChangeHook } from 'payload'
import { authNormalize } from './user-normalize'
import { isAdmin } from './content-access'
import { ensurePersonalTeam } from './ensure-personal-team'

const relId = (value: unknown): number | undefined => {
  if (value == null) return undefined
  if (typeof value === 'object') return (value as { id?: number }).id
  return value as number
}

/**
 * Keeps content pinned to a valid space:
 * - on create with no team, defaults to the user's personal team;
 * - whenever a team IS set, verifies the (non-admin) user is a member, so a
 *   client can't plant content in a team it doesn't belong to.
 */
export const attachTeamBeforeChange: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
}) => {
  const user = authNormalize(req.user)?.user
  if (!user) return data

  if (operation === 'create' && !data.team) {
    const team = await ensurePersonalTeam(req.payload, user.id, req)
    data.team = team.id
    return data
  }

  if (data.team && !isAdmin(user.roles)) {
    const teamId = relId(data.team)
    const team = await req.payload
      .findByID({ collection: 'teams', id: teamId as number, depth: 0, overrideAccess: true, req })
      .catch(() => null)
    const isMember = team?.members?.some((m) => relId(m.member) === user.id)
    if (!isMember) {
      throw new Error('You are not a member of the selected team.')
    }
  }

  return data
}
