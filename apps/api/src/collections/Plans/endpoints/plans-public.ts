import type { PayloadHandler } from 'payload'
import type { Plan } from '@/payload-types'
import { planEntitlements, planKind, type PlanKind } from '../features'

/** The shape the public pricing page renders. Nothing else leaves the API. */
export type PublicPlan = {
  id: number
  name: string
  slug: string
  tagline: string | null
  description: string | null
  /**
   * Which space may hold this plan. Sent because the panel's plan pickers filter
   * on it — `audience` cannot answer this, and does not try to.
   */
  kind: PlanKind
  /** Which pricing-page column. Presentation only; see `PLAN_AUDIENCES`. */
  audience: string
  interval: string
  priceCents: number
  currency: string
  badge: string | null
  isDefault: boolean
  /** Advertised bullets. Free text, read by nobody but the pricing page. */
  marketingFeatures: string[]
  /** The enforced limits, echoed so the page can show real numbers. */
  features: ReturnType<typeof planEntitlements>
}

export const toPublicPlan = (plan: Plan): PublicPlan => ({
  id: plan.id,
  name: plan.name,
  slug: plan.slug,
  tagline: plan.tagline ?? null,
  description: plan.description ?? null,
  kind: planKind(plan),
  audience: plan.audience ?? 'customer',
  interval: plan.interval ?? 'free',
  priceCents: plan.priceCents ?? 0,
  currency: plan.currency ?? 'IDR',
  badge: plan.badge ?? null,
  isDefault: Boolean(plan.isDefault),
  marketingFeatures: (plan.marketingFeatures ?? [])
    .map((row) => row?.label)
    .filter((label): label is string => Boolean(label)),
  features: planEntitlements(plan.features),
})

/**
 * The price list, with no credentials.
 *
 * `/pricing` and the landing page render logged-out, so they cannot go through
 * collection access. This is a deliberate exception to the rule that public
 * endpoints expose no list form: that rule exists because listing *invitations*
 * would enumerate other people's events. A price list is marketing copy — the
 * whole point is that everyone can read it.
 *
 * Still whitelisted through `toPublicPlan`, so adding an internal field to
 * `plans` (a payout percentage, an operator note) does not silently publish it.
 */
export const PlansPublicHandler: PayloadHandler = async (req) => {
  const found = await req.payload.find({
    collection: 'plans',
    where: {
      and: [{ isActive: { equals: true } }, { isPublic: { equals: true } }],
    },
    sort: 'sortOrder',
    limit: 50,
    depth: 0,
    // Intentional: the caller is anonymous by design, and the `where` above is
    // the access rule.
    overrideAccess: true,
    req,
  })

  return Response.json({ docs: found.docs.map((doc) => toPublicPlan(doc as Plan)) })
}
