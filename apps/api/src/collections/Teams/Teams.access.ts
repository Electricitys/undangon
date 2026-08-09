import { Team } from '@/payload-types'
import { checkRBAC } from '@/utils/check-rbac'
import { authNormalize } from '@/utils/user-normalize'
import { Access } from 'payload'

const isAdmin = (roles?: (string | null)[] | null) =>
  checkRBAC((roles as string[]) || [], ['system-admin', 'admin'])

/** Any member of the team can read it; admins read all. */
export const canReadTeam: Access<Team> = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  return { 'members.member': { in: [user.id] } }
}

/**
 * **Nobody creates a team by writing to this collection** — only operators.
 *
 * A shared team is a billable subject, so it comes into existence the way every
 * other billable thing does: an order, a transfer, and an operator marking it
 * paid (`Orders/provisioning.ts` → `provisionTeam`). A customer asks for one
 * through `POST /orders/request` with `type: 'team_create'`.
 *
 * This used to be "any authenticated user", which made a team the one paid-shaped
 * object anyone could mint for free — and each one carried its own free-tier
 * quota (3 invitations, 3 templates, 50 MB), so a loop over this endpoint was
 * unmetered storage with extra steps.
 *
 * The two legitimate server-side creators are unaffected because both run with
 * `overrideAccess`: `ensurePersonalTeam` (a user's private space, provisioned on
 * signup and never bought) and `provisionTeam`. Admins keep direct access so an
 * operator can fix an account from the Payload admin without inventing an order.
 */
export const canCreateTeam: Access<Team> = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  return isAdmin(user.roles)
}

/** Only the team's primary owner (or an admin) can rename/delete/manage it. */
export const canManageTeam: Access<Team> = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  return { owner: { equals: user.id } }
}
