import type { Payload, PayloadRequest, Where } from 'payload'
import type { Team } from '@/payload-types'
import { withUserLock } from './with-user-lock'

/** Stable, derivable identity for a user's personal team — the unique key. */
export const PERSONAL_TEAM_KEY_PREFIX = 'personal:'
export const personalTeamKey = (userId: number): string =>
  `${PERSONAL_TEAM_KEY_PREFIX}${userId}`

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
        name: `Personal`,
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
      return existing.team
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
