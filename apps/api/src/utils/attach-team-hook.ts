import type { CollectionBeforeChangeHook } from 'payload'
import { authNormalize } from './user-normalize'
import { getUserTeamIds, getWritableTeamIds, isAdmin } from './content-access'
import { quotaError } from './entitlements'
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
    // Writable, not merely a member: creating content in a space is a write, so an
    // unseated member must not be able to plant new rows in it.
    const writable = await getWritableTeamIds(req, user.id)

    if (!teamId || !writable.includes(teamId)) {
      // Being a member but not *writable* means the team is over its seats, and
      // "you are not a member" would be simply untrue — they can see the space,
      // they are in the list, and they have just been told they cannot type in it
      // for a reason nobody explained. Worth the extra query to say which it is.
      const member = teamId ? (await getUserTeamIds(req, user.id)).includes(teamId) : false

      throw quotaError(
        member
          ? 'This space has more members than seats, so you have read-only access. ' +
              'The team owner can add a seat from Teams.'
          : 'You are not a member of the selected team.',
      )
    }
  }

  return data
}
