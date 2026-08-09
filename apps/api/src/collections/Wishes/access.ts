import type { Access, FieldAccess, Where } from 'payload'
import { getUserTeamIds, getWritableTeamIds, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * A host sees every wish on their invitation, hidden ones included — moderating
 * something you cannot see is not moderation.
 *
 * The *public* list is not expressed here. It is the anonymous endpoint's job, and
 * keeping it there means `access.read` never has to encode "or anyone at all, but
 * only these columns, and only when the parent is published" — a condition an
 * access function cannot state without lying about one of the three.
 */
export const canReadWish: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getUserTeamIds(req, user.id)
  if (!teamIds.length) return false

  return { team: { in: teamIds } } satisfies Where
}

/**
 * Hiding and deleting are the host's, and the seated subset at that — same
 * read/write split the rest of the content model uses.
 */
export const canManageWish: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const teamIds = await getWritableTeamIds(req, user.id)
  if (!teamIds.length) return false

  return { team: { in: teamIds } } satisfies Where
}

/**
 * Nothing may `POST /wishes` directly.
 *
 * Every submission goes through the endpoint that knows the guards — the rate
 * limit, the honeypot, the link check, the cap, the closed flag. A collection-level
 * create would be a second door with none of them on it. Same line
 * `TeamJoinRequests` takes, and for the same reason.
 */
export const canCreateWish: Access = ({ req }) =>
  isAdmin(authNormalize(req.user)?.user?.roles)

/**
 * **A host may hide a wish. A host may never rewrite one.**
 *
 * This is the whole reason `name`, `message` and `attendance` carry field access
 * rather than relying on the panel to only send `status`. A wish is published
 * under somebody else's name; letting the page owner edit the words while keeping
 * the attribution would turn a guestbook into a forgery tool, and "the UI doesn't
 * offer it" is not a control.
 *
 * Create is left open because the create path is already `adminOnly` above and
 * runs with `overrideAccess` from the endpoint — denying it here would block the
 * only writer there is.
 */
export const immutableAfterCreate: FieldAccess = () => false
