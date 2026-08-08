import type { Payload, PayloadRequest, Where } from 'payload'
import type { Team } from '@/payload-types'
import { withUserLock } from './with-user-lock'

/** Stable, derivable identity for a user's personal team — the unique key. */
export const PERSONAL_TEAM_KEY_PREFIX = 'personal:'
export const personalTeamKey = (userId: number): string =>
  `${PERSONAL_TEAM_KEY_PREFIX}${userId}`

/**
 * The name every personal team used to have. Rows still carrying it were
 * auto-provisioned and never renamed by their owner, which is what makes the
 * back-fill below safe: anything else is a name someone chose.
 */
const LEGACY_PERSONAL_TEAM_NAME = 'Personal'

/**
 * What a user's private space is called.
 *
 * Every space is a real team, so the switcher and `/teams` list personal spaces
 * beside shared ones — and a column of identical "Personal" entries is useless
 * the moment a user belongs to more than one account, or an operator is looking
 * at someone else's. The word "Personal" still appears, as a badge and as the
 * switcher's subtitle, so the name itself carries the identity instead of
 * repeating the category.
 *
 * Falls back through name → username → id, because `name` is optional on
 * `users` while `username` is required and unique.
 */
export const personalTeamName = (user: {
  name?: string | null
  username?: string | null
  id: number
}): string => {
  const label = user.name?.trim() || user.username?.trim() || `User ${user.id}`
  return `${label}'s Space`
}

const nameForUser = async (
  payload: Payload,
  userId: number,
  req?: PayloadRequest,
): Promise<string> => {
  const user = await payload
    .findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true, req })
    .catch(() => null)
  return personalTeamName({
    name: user?.name,
    username: user?.username,
    id: userId,
  })
}

/**
 * Concurrent callers within this process share one execution. Cross-process
 * safety comes from the advisory lock + the unique constraint.
 *
 * Only shared for callers with no ambient transaction (the `/teams/mine`
 * endpoint — where the duplicate bug lives). A transactional caller must never
 * receive a team created inside a *different* transaction that might roll back.
 */
const inFlight = new Map<number, Promise<Team>>()

const personalTeamWhere = (userId: number): Where => ({
  or: [
    { personalKey: { equals: personalTeamKey(userId) } },
    // Legacy rows created before `personalKey` existed.
    { and: [{ isPersonal: { equals: true } }, { owner: { equals: userId } }] },
  ],
})

/**
 * Resolves a user's personal team deterministically: **always the oldest**, so
 * pre-existing duplicates can never make content appear to move between spaces.
 */
const findPersonalTeam = async (
  payload: Payload,
  userId: number,
  req?: PayloadRequest,
): Promise<{ team?: Team; total: number }> => {
  const res = await payload.find({
    collection: 'teams',
    where: personalTeamWhere(userId),
    sort: 'id', // oldest wins — deterministic across calls
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return { team: res.docs[0] as Team | undefined, total: res.totalDocs }
}

/**
 * Moves the user's pre-team content into their personal team. Probes with a
 * cheap `limit: 1` query first — the previous version ran two unconditional
 * bulk updates on *every* call, which made requests slow and widened the race
 * window it was supposed to be protected by.
 */
const backfillOrphanContent = async (
  payload: Payload,
  userId: number,
  teamId: number,
  req?: PayloadRequest,
): Promise<void> => {
  for (const collection of ['templates', 'invitations'] as const) {
    const where: Where = {
      and: [{ owner: { equals: userId } }, { team: { exists: false } }],
    }
    try {
      const orphans = await payload.find({
        collection,
        where,
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      if (orphans.totalDocs === 0) continue

      await payload.update({
        collection,
        where,
        data: { team: teamId },
        overrideAccess: true,
        req,
      })
    } catch (err) {
      // The team itself is what matters; surface the problem without failing the request.
      payload.logger.error(
        `ensurePersonalTeam: failed to backfill ${collection} for user ${userId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      )
    }
  }
}

/**
 * Renames a personal team that still carries the old generic `'Personal'`.
 *
 * Done here rather than in a migration for two reasons: the new name is derived
 * from the *user's* row, so a SQL migration would need a join and would freeze
 * whatever the name was at deploy time; and this function already runs on the
 * path every session hits (`/teams/mine`), so the back-fill costs nothing extra
 * and self-heals accounts created before the change.
 *
 * Only the exact legacy string is touched — anything else is a name the owner
 * chose, and renaming someone's space out from under them would be worse than
 * leaving it generic.
 */
const backfillPersonalTeamName = async (
  payload: Payload,
  team: Team,
  userId: number,
  req?: PayloadRequest,
): Promise<Team> => {
  if (team.name !== LEGACY_PERSONAL_TEAM_NAME) return team

  try {
    return (await payload.update({
      collection: 'teams',
      id: team.id,
      data: { name: await nameForUser(payload, userId, req) },
      overrideAccess: true,
      req,
    })) as Team
  } catch (err) {
    // The team is what matters; a cosmetic rename must never fail the request.
    payload.logger.error(
      `ensurePersonalTeam: could not rename personal team ${team.id}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return team
  }
}

const createPersonalTeam = async (
  payload: Payload,
  userId: number,
  req?: PayloadRequest,
): Promise<Team> => {
  try {
    // `personalKey` is derived by the Teams beforeChange hook (single source of truth).
    return (await payload.create({
      collection: 'teams',
      data: {
        name: await nameForUser(payload, userId, req),
        isPersonal: true,
        owner: userId,
        members: [{ member: userId, role: ['owner'] }],
      },
      overrideAccess: true,
      req,
    })) as Team
  } catch (err) {
    // Lost the race: the unique constraint on `personalKey` rejected this insert.
    // The winner's row is what we want, so re-read rather than failing.
    const { team } = await findPersonalTeam(payload, userId, req)
    if (team) return team
    throw err
  }
}

/**
 * Ensures the given user has exactly one personal team, then makes sure their
 * pre-team content lives in it. Idempotent and safe to call concurrently.
 *
 * "Everything is a team": personal space is just an `isPersonal` team of one, so
 * all content shares a single membership-based access rule.
 */
export const ensurePersonalTeam = async (
  payload: Payload,
  userId: number,
  req?: PayloadRequest,
): Promise<Team> => {
  // Sharing is only safe when no transaction is in play (see `inFlight` above).
  const shareable = !req?.transactionID

  const pending = shareable ? inFlight.get(userId) : undefined
  if (pending) return pending

  const task = (async (): Promise<Team> => {
    const existing = await findPersonalTeam(payload, userId, req)

    if (existing.total > 1) {
      payload.logger.warn(
        `ensurePersonalTeam: user ${userId} has ${existing.total} personal teams; using the oldest (#${existing.team?.id}). Delete the extras from /teams.`,
      )
    }

    if (existing.team) {
      await backfillOrphanContent(payload, userId, existing.team.id, req)
      return backfillPersonalTeamName(payload, existing.team, userId, req)
    }

    // Serialize the create path so concurrent callers queue instead of racing.
    const team = await withUserLock(payload, userId, async () => {
      const recheck = await findPersonalTeam(payload, userId, req)
      if (recheck.team) return recheck.team
      return createPersonalTeam(payload, userId, req)
    })

    await backfillOrphanContent(payload, userId, team.id, req)
    return team
  })()

  if (!shareable) return task

  inFlight.set(userId, task)
  try {
    return await task
  } finally {
    inFlight.delete(userId)
  }
}
