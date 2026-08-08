import type { PayloadHandler } from 'payload'
import { authNormalize } from '@/utils/user-normalize'
import { getUserTeamIds, isAdmin } from '@/utils/content-access'
import { resolveTeamEntitlements, teamUsage } from '@/utils/entitlements'
import { forbidden, notFound } from '@/utils/endpoint-responses'

/**
 * What this team is allowed, and what it has actually used.
 *
 * One endpoint rather than four client queries: the billing page draws four
 * meters, and each needs both a limit (from the plan) and a count (from a
 * different collection). Doing that in the browser meant a `useList` per meter
 * plus a subscription lookup, all refetching independently — and `media` totals
 * are not something the client should be summing across a paginated list.
 *
 * The counts come from the same `teamUsage` the quota hooks measure against, so
 * the bar a user sees and the rule that rejects their next write cannot disagree.
 */
export const TeamEntitlementsHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  const teamId = Number(routeParams?.id)
  if (!Number.isFinite(teamId)) {
    return Response.json({ errors: [{ message: 'A team id is required.' }] }, { status: 400 })
  }

  if (!isAdmin(user.roles)) {
    const memberOf = await getUserTeamIds(req, user.id)
    // 404 rather than 403: the same answer for "not yours" and "does not exist",
    // so this cannot be used to probe which team ids are real.
    if (!memberOf.includes(teamId)) return notFound()
  }

  const [entitlements, usage, team] = await Promise.all([
    resolveTeamEntitlements(payload, teamId, req),
    teamUsage(payload, teamId, req),
    payload
      .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
      .catch(() => null),
  ])

  return Response.json({
    teamId,
    isPersonal: Boolean(team?.isPersonal),
    entitlements,
    usage,
  })
}
