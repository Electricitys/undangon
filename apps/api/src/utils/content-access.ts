import type { Access, Payload, PayloadRequest, Where } from 'payload'
import { checkRBAC } from './check-rbac'
import { authNormalize } from './user-normalize'

export const isAdmin = (roles?: (string | null)[] | null): boolean =>
  checkRBAC((roles as string[]) || [], ['system-admin', 'admin'])

const relId = (value: unknown): number | undefined => {
  if (value == null) return undefined
  if (typeof value === 'object') return (value as { id?: number }).id
  return value as number
}

/**
 * Team ids the user belongs to. Querying a team's own nested `members.member`
 * array is supported (same-collection), so we resolve ids here and then scope
 * content by `team in [...]` — avoiding fragile cross-relationship deep filters.
 */
export const getUserTeamIds = async (
  req: PayloadRequest,
  userId: number,
): Promise<number[]> => {
  const res = await req.payload.find({
    collection: 'teams',
    where: { 'members.member': { in: [userId] } },
    limit: 1000,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return res.docs.map((d) => d.id as number)
}

/**
 * Content is visible to members of its team. A legacy fallback covers content
 * created before teams existed (no team + owned by the user). `allowPublic`
 * adds the `visibility: public` read exception (templates).
 */
export const contentRead =
  (opts?: { allowPublic?: boolean }): Access =>
  async ({ req }) => {
    const user = authNormalize(req.user)?.user
    if (!user) return false
    if (isAdmin(user.roles)) return true

    const teamIds = await getUserTeamIds(req, user.id)
    const or: Where[] = [
      { and: [{ team: { exists: false } }, { owner: { equals: user.id } }] },
    ]
    if (teamIds.length) or.unshift({ team: { in: teamIds } })
    if (opts?.allowPublic) or.push({ visibility: { equals: 'public' } })
    return { or }
  }

/** Create/update/delete: members of the content's team (no public exception). */
export const contentManage: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getUserTeamIds(req, user.id)
  const or: Where[] = [
    { and: [{ team: { exists: false } }, { owner: { equals: user.id } }] },
  ]
  if (teamIds.length) or.unshift({ team: { in: teamIds } })
  return { or }
}

/** Any authenticated user may create; the beforeChange hook validates the team. */
export const contentCreate: Access = ({ req }) =>
  Boolean(authNormalize(req.user)?.user)

/**
 * Admin-only, as an `Access` function.
 *
 * `isAdmin(authNormalize(req.user)?.user?.roles)` was spelled out in ten places
 * once the billing collections landed. It always has to go through
 * `authNormalize`, because `req.user` may be an API-key document whose `owner` is
 * the real user — which is exactly the kind of detail that gets dropped on the
 * tenth copy.
 */
export const adminOnly: Access = ({ req }) =>
  isAdmin(authNormalize(req.user)?.user?.roles)

/**
 * Read access for rows that belong to a team: members see their team's rows,
 * admins see everything.
 *
 * `fields` names the relationship(s) that count as "belongs to me" — usually
 * just `team`, but an order is visible to its seller too, and a template usage
 * to the designer whose template was used. Unlike `contentRead` there is no
 * legacy no-team fallback and no public exception: every one of these rows was
 * created after teams existed, and none of them is ever public.
 */
export const teamScopedRead =
  (fields: readonly string[] = ['team']): Access =>
  async ({ req }) => {
    const user = authNormalize(req.user)?.user
    if (!user) return false
    if (isAdmin(user.roles)) return true

    const teamIds = await getUserTeamIds(req, user.id)
    if (!teamIds.length) return false

    const or: Where[] = fields.map((field) => ({ [field]: { in: teamIds } }))
    return or.length === 1 ? or[0]! : { or }
  }

/**
 * Imperative membership check for custom endpoint handlers (which run with
 * overrideAccess and must enforce authorization themselves).
 */
export const userCanManageContent = async (
  payload: Payload,
  content: { owner?: unknown; team?: unknown },
  user: { id: number; roles?: (string | null)[] | null },
  req?: PayloadRequest,
): Promise<boolean> => {
  if (isAdmin(user.roles)) return true
  if (relId(content.owner) === user.id) return true

  const teamId = relId(content.team)
  if (!teamId) return false

  const team = await payload
    .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
    .catch(() => null)
  return Boolean(
    team?.members?.some((m) => relId(m.member) === user.id),
  )
}
