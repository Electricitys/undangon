import type { Payload, PayloadRequest } from 'payload'
import type { Template } from '@/payload-types'
import { relId } from './rel-id'
import { isAdmin } from './content-access'
import { resolveTeamEntitlements } from './entitlements'
import { isPriced, type ListingModel } from '@/collections/Templates/listing'

/** Why a team may use a template — and the value written to the usage ledger. */
export type TemplateAccessVia = 'free' | 'plan' | 'purchase'

export type TemplateAccess =
  | { allowed: true; via: TemplateAccessVia }
  | { allowed: false; reason: 'needs_plan' | 'needs_purchase'; model: ListingModel }

/**
 * Every active template licence this team holds, as a set of template ids.
 *
 * Memoized per request because the callers are *list* paths: the field-level gate
 * on `templates.data` runs once per row, and `/catalog` renders sixty. One query
 * per request beats sixty, and it is the same shape whether the page shows one
 * template or a hundred.
 */
export const licensedTemplateIds = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<Set<number>> => {
  const cacheKey = `__licenses:${teamId}`
  const cached = req?.context?.[cacheKey] as Set<number> | undefined
  if (cached) return cached

  const found = await payload.find({
    collection: 'licenses',
    where: { and: [{ team: { equals: teamId } }, { status: { equals: 'active' } }] },
    limit: 0,
    depth: 0,
    select: { template: true, expiresAt: true },
    overrideAccess: true,
    req,
  })

  const now = Date.now()
  const ids = new Set<number>()
  for (const licence of found.docs) {
    // A licence with a past `expiresAt` is spent. Evaluated on read for the same
    // reason subscription expiry is: there is no scheduler to sweep it.
    if (licence.expiresAt && new Date(licence.expiresAt).getTime() < now) continue
    const id = relId(licence.template)
    if (id) ids.add(id)
  }

  if (req?.context) req.context[cacheKey] = ids
  return ids
}

/**
 * **The one entitlement question in the marketplace:** may this team use this
 * template?
 *
 * Three business models, one answer — which is what lets a plan-included tier and
 * per-template sales coexist without any caller branching on which applied. The
 * `via` it returns is not decoration: it is what `template-usages` records, and
 * therefore what a royalty split is later computed from.
 *
 * Order matters. Ownership and admin come first, so a designer is never locked out
 * of their own work and an operator can always reproduce a customer's problem.
 */
export const resolveTemplateAccess = async (
  payload: Payload,
  template: Pick<Template, 'id' | 'team' | 'listing'>,
  user: { id: number; roles?: (string | null)[] | null },
  teamId: number,
  req?: PayloadRequest,
): Promise<TemplateAccess> => {
  if (isAdmin(user.roles)) return { allowed: true, via: 'free' }

  // Your own team's template is yours, listed or not, priced or not.
  if (relId(template.team) === teamId) return { allowed: true, via: 'free' }

  const model = (template.listing?.model ?? 'free') as ListingModel

  // `free` covers the whole pre-marketplace catalog: a template with no listing
  // group at all reads as free, so nothing that worked before now asks for money.
  if (model === 'free') return { allowed: true, via: 'free' }

  if (model === 'included') {
    const entitlements = await resolveTeamEntitlements(payload, teamId, req)
    return entitlements.marketplaceAccess
      ? { allowed: true, via: 'plan' }
      : { allowed: false, reason: 'needs_plan', model }
  }

  if (isPriced(model)) {
    const licensed = await licensedTemplateIds(payload, teamId, req)
    return licensed.has(template.id)
      ? { allowed: true, via: 'purchase' }
      : { allowed: false, reason: 'needs_purchase', model }
  }

  // Unreachable while `LISTING_MODELS` has three members; fail closed if a fourth
  // is added without extending this function.
  return { allowed: false, reason: 'needs_purchase', model }
}
