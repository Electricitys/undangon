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

/** Any authenticated user can create a team. */
export const canCreateTeam: Access<Team> = ({ req }) =>
  Boolean(authNormalize(req.user)?.user)

/** Only the team's primary owner (or an admin) can rename/delete/manage it. */
export const canManageTeam: Access<Team> = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  return { owner: { equals: user.id } }
}
