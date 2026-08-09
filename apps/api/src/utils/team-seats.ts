import type { Team } from '@/payload-types'
import { relId } from './rel-id'

/**
 * How long a team keeps its old seat allowance after a paid plan lapses.
 *
 * Long enough that a missed transfer over a weekend does not lock colleagues out
 * mid-project, short enough that it is not a second free tier. Nothing emails a
 * warning (there is no email adapter), so the whole notice period is carried by
 * banners in the app — which argues for generous rather than tight.
 */
export const SEAT_GRACE_DAYS = 14

export const seatGraceDeadline = (from: Date = new Date()): string =>
  new Date(from.getTime() + SEAT_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString()

const graceActive = (team: Pick<Team, 'seatGraceUntil'>): boolean =>
  Boolean(team.seatGraceUntil && new Date(team.seatGraceUntil).getTime() > Date.now())

/**
 * How many seats this team may actually fill right now.
 *
 * `max` of the current allowance and the grace allowance, never a replacement:
 * a team that lapses from Studio *and then buys a smaller plan* should keep the
 * better of the two while the grace runs, not be pushed down by it. Taking the
 * maximum also means a stale grace stamp can never *reduce* anyone's seats — the
 * failure mode of this function is being too generous, which is the right one.
 */
export const effectiveSeats = (
  team: Pick<Team, 'seatGraceUntil' | 'seatGraceSeats'>,
  entitledSeats: number,
): number => {
  if (!graceActive(team)) return entitledSeats
  return Math.max(entitledSeats, team.seatGraceSeats ?? 0)
}

/** Whether the grace window is running, for banner copy and its deadline. */
export const seatGrace = (
  team: Pick<Team, 'seatGraceUntil' | 'seatGraceSeats'>,
): { active: boolean; until: string | null; seats: number | null } => ({
  active: graceActive(team),
  until: team.seatGraceUntil ?? null,
  seats: team.seatGraceSeats ?? null,
})

/**
 * Which members hold the seats — the owner, then the rest in the order they
 * joined, up to `count`.
 *
 * The ordering *is* the policy, so it is worth being explicit about why:
 *
 * - **The owner is never displaced.** They are the only role with write power on
 *   the team, and the only person who can buy seats or remove members — locking
 *   them out would remove the one route back.
 * - **Newest loses access first**, because the array preserves insertion order
 *   (Payload stores `_order`) and the owner is index 0 by construction, pushed in
 *   by the Teams `beforeChange` on create. That falls out for free, and it is the
 *   least surprising rule: the person added last is the one who most recently
 *   knew the team was near its limit.
 *
 * Deterministic, so the same member is suspended on every request — a rule that
 * shuffled would be far worse than a strict one.
 */
export const seatedMemberIds = (
  team: Pick<Team, 'owner' | 'members'>,
  count: number,
): number[] => {
  const ownerId = relId(team.owner)
  const ordered: number[] = []

  if (ownerId) ordered.push(ownerId)
  for (const row of team.members ?? []) {
    const id = relId(row.member)
    if (id && !ordered.includes(id)) ordered.push(id)
  }

  return ordered.slice(0, Math.max(0, count))
}

/**
 * Members who are still in the team but can no longer change anything.
 *
 * Surfaced so the UI can *name them* — "Budi and Sari will lose editing on 23
 * August" is actionable; a red meter is not. Empty whenever the team is within
 * its seats, which is the normal case.
 */
export const unseatedMemberIds = (
  team: Pick<Team, 'owner' | 'members'>,
  count: number,
): number[] => {
  const seated = new Set(seatedMemberIds(team, count))
  const all: number[] = []
  for (const row of team.members ?? []) {
    const id = relId(row.member)
    if (id && !seated.has(id) && !all.includes(id)) all.push(id)
  }
  return all
}
