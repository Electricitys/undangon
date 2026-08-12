import type { FieldAccess } from 'payload'
import type { Template } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { getUserTeamIds, isAdmin } from '@/utils/content-access'
import { relId } from '@/utils/rel-id'
import { resolveTemplateAccess } from '@/utils/template-access'

/**
 * Field-level read gate on the GrapesJS project JSON.
 *
 * **This is what makes a priced template sellable.** `contentRead` grants read on
 * any `visibility: 'public'` template, so before this, one `GET /templates` handed
 * a signed-in user the complete design of everything in the catalog — and a paid
 * template would have been paid-for-nothing. The gate is on `data` specifically,
 * so the marketplace can still list title, price, category and thumbnail freely;
 * only the thing you are buying is withheld.
 *
 * The real enforcement point for *use* is `POST /invitations/from-template`, which
 * copies server-side. This closes the read path beside it: two doors, both locked,
 * because either one open is a free template.
 *
 * Cost is why the checks are ordered as they are. This runs **once per row** on a
 * list read, so the common cases — no session, an unlisted/free template, your own
 * team — resolve with no query at all, and the two that need data
 * (`resolveTeamEntitlements`, `licensedTemplateIds`) are memoized per request. A
 * sixty-template catalog costs at most two extra queries in total.
 *
 * ### Known limitation, stated rather than papered over
 * `GET /templates/public/:slug` still returns `data` for any non-private template,
 * because the public render at `/t/[slug]` needs it — the web app calls that
 * endpoint server-side and emits HTML, so the JSON never reaches a browser, but the
 * endpoint itself is anonymous. A determined caller can therefore lift a priced
 * template's design from it. Previewing a digital good is inherently copyable
 * (a screenshot is the floor), and gating it would break the shop window that sells
 * the thing. Tracked in `docs/RISKS.md` (priced-template-lift).
 */
export const canReadTemplateData: FieldAccess<Template> = async ({ req, doc }) => {
  // No document means a create/validate pass, not a read of someone's design.
  if (!doc) return true

  const user = authNormalize(req.user)?.user
  // Anonymous reads never reach here through collection access (`contentRead`
  // requires a user); the public endpoint runs with `overrideAccess` and is
  // handled separately. Fail closed anyway.
  if (!user) return false
  if (isAdmin(user.roles)) return true

  const model = doc.listing?.model ?? 'free'
  if (model === 'free') return true

  const ownerTeam = relId(doc.team)
  const teamIds = await getUserTeamIds(req, user.id)
  if (ownerTeam && teamIds.includes(ownerTeam)) return true

  // Priced or plan-gated, and not theirs. Resolve against the team they are
  // working in — falling back to any team they belong to, because a field-access
  // call carries no notion of the active space.
  for (const teamId of teamIds) {
    const access = await resolveTemplateAccess(req.payload, doc, user, teamId, req)
    if (access.allowed) return true
  }

  return false
}
