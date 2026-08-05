import type { PayloadHandler } from 'payload'
import { authNormalize } from '@/utils/user-normalize'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

/**
 * GET /api/teams/mine — ensures the caller has a personal team (self-healing for
 * users created before this feature), then returns the teams they belong to.
 * The web space-switcher hits this on load.
 */
export const TeamsMineHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) {
    return Response.json({ errors: [{ message: 'Unauthorized' }] }, { status: 401 })
  }

  await ensurePersonalTeam(req.payload, user.id, req)

  const teams = await req.payload.find({
    collection: 'teams',
    where: { 'members.member': { in: [user.id] } },
    // Personal first, then oldest-first so the canonical personal team is always
    // docs[0] of the personal group — matching how ensurePersonalTeam resolves it.
    sort: ['-isPersonal', 'id'],
    depth: 1,
    limit: 100,
    overrideAccess: false,
    user: req.user,
    req,
  })

  return Response.json(teams)
}
