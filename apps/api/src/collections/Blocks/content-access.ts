import type { FieldAccess } from 'payload'
import type { Block } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { getUserTeamIds, isAdmin } from '@/utils/content-access'
import { relId } from '@/utils/rel-id'
import { resolveBlockAccess } from '@/utils/block-access'

/**
 * Field-level read gate on a block's fragment.
 *
 * **This is what makes "browse the whole library, buy in the canvas" safe by
 * construction.** `canReadBlock` grants read on any public block, so without this
 * one `GET /blocks` would hand a signed-in user the design of every block in the
 * marketplace — and a paid block would be paid-for-nothing. The gate is on
 * `content` specifically, so the library panel can still show title, role, cover,
 * model and price for everything; only the thing being sold is withheld.
 *
 * The enforcement point for *use* is `POST /blocks/use/:id`, which returns the
 * fragment server-side after resolving the same entitlement. This closes the read
 * path beside it: two doors, both locked, because either one open is a free block.
 *
 * Cost is why the checks are ordered as they are. This runs **once per row** on a
 * list read, so the common cases — no session, a free block, your own team —
 * resolve with no query at all, and the two that need data
 * (`resolveTeamEntitlements`, `licensedBlockIds`) are memoized per request. A
 * two-hundred-block library costs at most two extra queries in total.
 *
 * Unlike templates there is **no anonymous by-slug endpoint that returns
 * `content`**. Templates have one because `/t/[slug]` renders a whole template
 * page and the web app calls it server-side; that endpoint is the one accepted
 * leak in the marketplace (`docs/RISKS.md`, priced-template-lift). Nothing needs to render a
 * block standalone, so the equivalent hole is simply not opened here.
 */
export const canReadBlockContent: FieldAccess<Block> = async ({ req, doc }) => {
  // No document means a create/validate pass, not a read of someone's design.
  if (!doc) return true

  const user = authNormalize(req.user)?.user
  // Anonymous reads never reach here through collection access (`contentRead`
  // requires a user). Fail closed anyway.
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const model = doc.listing?.model ?? 'free'
  if (model === 'free') return true

  const ownerTeam = relId(doc.team)
  const teamIds = await getUserTeamIds(req, user.id)
  if (ownerTeam && teamIds.includes(ownerTeam)) return true

  // Priced or plan-gated, and not theirs. Resolve against every team they belong
  // to, because a field-access call carries no notion of the active space.
  for (const teamId of teamIds) {
    const access = await resolveBlockAccess(req.payload, doc, user, teamId, req)
    if (access.allowed) return true
  }

  return false
}
