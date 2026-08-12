import type { Access, Payload, PayloadRequest, Where } from 'payload'
import type { Team } from '@/payload-types'
import { checkRBAC } from './check-rbac'
import { authNormalize } from './user-normalize'
import { resolveTeamEntitlements } from './entitlements'
import { effectiveSeats, seatedMemberIds } from './team-seats'

/**
 * The operator roles.
 *
 * Named rather than inlined because `isAdmin` is no longer the only thing that
 * needs the list: `notify({ to: { admins: true } })` has to *find* the operators
 * in order to tell them an order arrived, and a second hand-typed copy of
 * `['system-admin', 'admin']` is exactly the drift `adminOnly`'s note below says
 * went wrong the tenth time. Mirrored in `apps/web/components/constants.ts` for
 * the route guards.
 */
export const ADMIN_ROLES = ['system-admin', 'admin'] as const

export const isAdmin = (roles?: (string | null)[] | null): boolean =>
  checkRBAC((roles as string[]) || [], [...ADMIN_ROLES])

/**
 * May this user *sell* things — list a template, a block or a pack.
 *
 * Two gates guard selling and they answer different questions: this one asks
 * "is this account a designer account", and `entitlements.canSellTemplates` asks
 * "does their plan include selling". Both must pass. The role is what
 * `apps/web`'s `requireRole(DESIGNER_ROLES)` guards the studio routes with, and
 * the two lists have to agree — mirrored in `apps/web/components/constants.ts`.
 *
 * `system-admin` is deliberately absent, matching the web constant: it is an
 * infrastructure role, and operators who genuinely need to act on a listing go
 * through the admin branch of the review endpoints instead.
 */
export const isDesigner = (roles?: (string | null)[] | null): boolean =>
  checkRBAC((roles as string[]) || [], ['designer', 'admin'])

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
const getUserTeams = async (req: PayloadRequest, userId: number): Promise<Team[]> => {
  const res = await req.payload.find({
    collection: 'teams',
    where: { 'members.member': { in: [userId] } },
    limit: 1000,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return res.docs as Team[]
}

export const getUserTeamIds = async (
  req: PayloadRequest,
  userId: number,
): Promise<number[]> => (await getUserTeams(req, userId)).map((team) => team.id)

/**
 * Team ids this user may **write** in — the seated subset of {@link getUserTeamIds}.
 *
 * Seats are enforced twice, for two different failure modes. `enforceSeatQuota`
 * stops a team *growing* past its allowance; this stops a team that is *already*
 * past it — because it downgraded or let a plan lapse — from having more people
 * editing than it pays for. Without it, seats would be unenforceable after any
 * downgrade: subscribe once with twenty seats, cancel, keep twenty forever.
 *
 * **Read access is deliberately untouched.** Someone who loses a seat keeps
 * seeing the space and everything in it; they simply cannot change it. Taking
 * away sight of work they contributed to would be punishing a person for their
 * team owner's lapsed payment.
 *
 * Cost: `getUserTeamIds` already loads the full team documents, members array
 * included, so the only extra work is one entitlement resolution per team — and
 * `resolveTeamEntitlements` memoizes per team per request. Users belong to one or
 * two spaces, so this is one or two cached lookups, not a query per member.
 *
 * Fails **open** on a resolution error: a bug here would silently strip write
 * access from paying customers, which is far worse than briefly over-granting it.
 */
export const getWritableTeamIds = async (
  req: PayloadRequest,
  userId: number,
): Promise<number[]> => {
  const teams = await getUserTeams(req, userId)
  const writable: number[] = []

  for (const team of teams) {
    // A personal space is a team of one by construction — it can never be over
    // its allowance, and checking would cost a lookup on the commonest path.
    if (team.isPersonal) {
      writable.push(team.id)
      continue
    }

    try {
      const entitlements = await resolveTeamEntitlements(req.payload, team.id, req)
      const seats = effectiveSeats(team, entitlements.seats)
      if (seatedMemberIds(team, seats).includes(userId)) writable.push(team.id)
    } catch {
      writable.push(team.id)
    }
  }

  return writable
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

/**
 * Create/update/delete: **seated** members of the content's team.
 *
 * `getWritableTeamIds`, not `getUserTeamIds` — a member the team no longer has a
 * seat for keeps reading (`contentRead` above) but stops writing.
 */
export const contentManage: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getWritableTeamIds(req, user.id)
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
  if (!team?.members?.some((m) => relId(m.member) === user.id)) return false

  // Membership is necessary but no longer sufficient: this is the *write* check
  // used by the editor save endpoints, both publish endpoints and the listing
  // endpoint, so it has to agree with `contentManage` about who holds a seat.
  if (team.isPersonal) return true

  try {
    const entitlements = await resolveTeamEntitlements(payload, teamId, req)
    return seatedMemberIds(team, effectiveSeats(team, entitlements.seats)).includes(user.id)
  } catch {
    // Fail open, for the same reason `getWritableTeamIds` does.
    return true
  }
}
