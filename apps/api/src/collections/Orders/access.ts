import type { Access, Where } from 'payload'
import { getUserTeamIds, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { adminOnly } from '@/utils/content-access'

/**
 * Both sides of a sale can see the order — the buyer's team and, for a
 * marketplace purchase, the seller's team (that is how a designer will see what
 * they earned). Admins see everything.
 *
 * Not `teamScopedRead(['team', 'sellerTeam'])`, because it needs one clause that
 * is not a team at all: the person who *requested* the upgrade keeps sight of
 * their own order even if they later leave the team.
 */
export const canReadOrder: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getUserTeamIds(req, user.id)
  const or: Where[] = [{ requestedBy: { equals: user.id } }]
  if (teamIds.length) {
    or.push({ team: { in: teamIds } }, { sellerTeam: { in: teamIds } })
  }
  return { or }
}

/**
 * Admin-only over HTTP — including *create*.
 *
 * A customer must never be able to POST an order, because `amountCents` and
 * `status` live on the same row: a client-authored order is a client-authored
 * price. Intent goes through `POST /orders/request`, which computes the amount
 * server-side from the plan or template and forces `status: 'pending'`.
 */
export const canManageOrder = adminOnly
