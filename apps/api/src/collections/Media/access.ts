import type { Access, FieldAccess, Where } from 'payload'
import { getUserTeamIds, getWritableTeamIds, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Asset authorization.
 *
 * Assets live in one of three scopes, and all three fall out of `team` + `scope`
 * rather than a bespoke visibility enum:
 *
 * - **private**  — `team` is the uploader's personal team
 * - **shared**   — `team` is a shared team they belong to
 * - **platform** — `scope: 'platform'`, `team: null`, curated by admins
 *
 * This deliberately does *not* reuse `contentRead()` from `utils/content-access`
 * (as templates/invitations do) because assets need two extra branches: the
 * always-visible platform library, and the static-file path below.
 */

/** Only admins may curate the platform library or move assets into it. */
export const isAdminField: FieldAccess = ({ req }) =>
  isAdmin(authNormalize(req.user)?.user?.roles)

/**
 * Team ids plus the legacy branch, shared by read/update/delete.
 * Legacy = rows created before assets were team-scoped: no team, owned by the user.
 */
const teamScopedWhere = async (
  req: Parameters<Access>[0]['req'],
  userId: number,
  /** Narrow to seats the user actually holds — write paths only. */
  scope: 'read' | 'write' = 'read',
): Promise<Where[]> => {
  const teamIds =
    scope === 'write'
      ? await getWritableTeamIds(req, userId)
      : await getUserTeamIds(req, userId)
  const or: Where[] = [{ and: [{ team: { exists: false } }, { owner: { equals: userId } }] }]
  if (teamIds.length) or.unshift({ team: { in: teamIds } })
  return or
}

export const canReadMedia: Access = async ({ req, isReadingStaticFile }) => {
  // Serving the file's *bytes*, not listing documents.
  //
  // Payload runs collection read access on the static-file route too
  // (`uploads/endpoints/getFile.ts` -> `checkFileAccess`), and published
  // invitations are viewed logged-out — so gating this on a session would make
  // every image on every public page 403. The filename is the capability here;
  // `randomizeUploadFilename` (see hooks.ts) is what makes it unguessable.
  // Listing stays fully team-scoped below.
  if (isReadingStaticFile) return true

  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const or = await teamScopedWhere(req, user.id)
  or.push({ scope: { equals: 'platform' } }) // the shared library, visible to everyone
  return { or }
}

/** Any authenticated user may upload; `attachMediaTeam` validates the target team. */
export const canCreateMedia: Access = ({ req }) => Boolean(authNormalize(req.user)?.user)

/**
 * Editing and deleting an asset requires membership of its team. Platform
 * library rows are explicitly excluded — a member must not be able to delete a
 * curated asset that other teams depend on.
 */
export const canManageMedia: Access = async ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const and: Where[] = [
    { scope: { not_equals: 'platform' } },
    // Uploading and deleting are writes, so an unseated member cannot do either
    // — though they keep seeing the library (`canReadMedia` above), which is what
    // makes a published invitation's images keep working for them.
    { or: await teamScopedWhere(req, user.id, 'write') },
  ]
  return { and }
}
