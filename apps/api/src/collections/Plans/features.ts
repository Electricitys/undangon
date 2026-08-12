import type { Field } from 'payload'

/**
 * How often a plan is paid for. There is no payment gateway — an operator
 * records the transfer by hand — so this is presentation plus the arithmetic
 * behind `currentPeriodEnd`, not a scheduler.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum
 * types. Mirrored with display labels in `apps/web/components/constants.ts`.
 */
export const PLAN_INTERVALS = ['free', 'one_time', 'monthly', 'yearly'] as const

export type PlanInterval = (typeof PLAN_INTERVALS)[number]

/**
 * Who a plan is pitched at — **presentation only**, and the axis `/pricing`
 * groups its columns by: `customer` is the event side, `designer` and `team`
 * together are the business side.
 *
 * Deliberately *not* the enforced axis. `kind` decides which space may hold a
 * plan, and the two do not line up: Profesional is pitched at designers and is
 * an `individual` plan, so grouping the pricing page by `kind` would file a
 * business subscription beside the one-time event tiers.
 */
export const PLAN_AUDIENCES = ['customer', 'team', 'designer'] as const

export type PlanAudience = (typeof PLAN_AUDIENCES)[number]

/**
 * Which kind of space may hold this plan — the enforced half of "personal vs
 * shared".
 *
 * A personal space is one member by construction, so a multi-seat plan bought
 * there buys capacity that can never be filled; a shared team on a single-seat
 * plan is a space nobody can be invited into. Both were possible until this
 * field existed: the `subscription` branch of `POST /orders/request` never read
 * the team at all.
 *
 * An explicit label rather than the old `seats > 1` inference. That inference was
 * right that the seat count is what gets enforced, and wrong that a label must
 * therefore drift from it — the `validate` on `plans.kind` refuses a `team` plan
 * with one seat, so it cannot. What the inference could not express is the case
 * that made this necessary: Profesional sells to a solo designer, grants one
 * seat, and is still a *business* tier.
 *
 * Two values, not three. "Enterprise" is a `team` plan with its own limits and
 * price — a category is needed per shape of space, and there are two.
 *
 * Adding a value requires a migration: Postgres `select` fields are real enum types.
 */
export const PLAN_KINDS = ['individual', 'team'] as const

export type PlanKind = (typeof PLAN_KINDS)[number]

/** Months added to `currentPeriodEnd` when an order for this interval is paid. */
export const INTERVAL_MONTHS: Record<PlanInterval, number | null> = {
  free: null, // perpetual
  one_time: 12, // "hosting aktif 1 tahun" — the one-time tier buys a year
  monthly: 1,
  yearly: 12,
}

/**
 * What a plan actually *permits* — the enforced half of a plan.
 *
 * Deliberately narrow. Anything a plan wants to *advertise* but not enforce
 * belongs in `plans.marketingFeatures`, which no code reads. That split is the
 * mechanism behind the project rule that a public page must never promise a
 * control that does not exist: adding a bullet is free, adding an entitlement
 * means writing the check.
 *
 * **All ten are enforced today** — the four content limits, `seats`,
 * `removeWatermark`, `maxGuests` and `guestCheckin`, by the quota hooks,
 * `resolveWatermark` and the check-in endpoints; `marketplaceAccess` and
 * `canSellTemplates` by the entitlement resolvers in `utils/template-access.ts`
 * and `utils/block-access.ts` and by the two listing endpoints. Anything a plan
 * wants to advertise without enforcing still belongs in `marketingFeatures`.
 *
 * `null` on a numeric limit means unlimited, not zero.
 */
export type PlanEntitlements = {
  maxInvitations: number | null
  maxTemplates: number | null
  /**
   * Saved blocks per team.
   *
   * Unlike the two above, this caps something *every* customer does, not just
   * designers: saving a section for reuse is an ordinary editing action, so
   * without a ceiling the free tier is a row-per-click write surface.
   */
  maxBlocks: number | null
  storageMb: number | null
  seats: number
  removeWatermark: boolean
  /**
   * Saved guests **per invitation**, not per team — a space running three
   * weddings should not have them share one pool, the way storage and invitation
   * count legitimately do.
   *
   * `0` is meaningful here, and is the only limit in this type where it is: it
   * means *no saved guest list at all*, which is the free tier. Those customers
   * still get the message composer, they just type a name at a time and nothing
   * is stored — so there is no code to track, no RSVP to record and nothing to
   * cap. That makes `0` an upsell rather than a ceiling, and the quota hook says
   * so in a different sentence.
   */
  maxGuests: number | null
  /** QR check-in at the door: minting an usher link, and scanning through it. */
  guestCheckin: boolean
  /**
   * Unlocks every `listing.model: 'included'` item — templates *and* blocks.
   *
   * Deliberately one flag for both kinds. "Marketplace access" is what the
   * customer is buying, and a plan that included one kind but not the other
   * would be two entitlements wearing one name.
   */
  marketplaceAccess: boolean
  /**
   * Lets this team list things for sale — templates, blocks and packs alike.
   *
   * The name predates blocks and is kept because renaming a plan feature is a
   * migration under live subscribers for no behavioural gain. If pricing ever
   * wants a blocks-only designer tier, split it then; today one gate is the
   * honest model, because one review queue and one revenue share govern both.
   * Note this is only half the selling gate — `isDesigner` is the other half.
   */
  canSellTemplates: boolean
}

/**
 * What a team gets with no subscription and no `isDefault` plan in the database.
 *
 * Exists so the platform is functional against an empty `plans` table: a fresh
 * checkout, a test worker that seeds no plans, or an operator who deleted the
 * free tier by mistake. Without it, `resolveTeamEntitlements` would have to
 * either fail closed (locking everyone out) or fail open (giving everyone
 * everything) — both worse than a stated, conservative floor.
 */
export const FREE_FALLBACK: PlanEntitlements = {
  maxInvitations: 3,
  maxTemplates: 3,
  maxBlocks: 10,
  storageMb: 50,
  seats: 1,
  removeWatermark: false,
  maxGuests: 0,
  guestCheckin: false,
  marketplaceAccess: false,
  canSellTemplates: false,
}

/**
 * The typed `features` group.
 *
 * Was a bare `features: json`, which meant the Payload admin form showed a raw
 * JSON textarea, `Plan['features']` typed as `unknown`, and a typo in a key
 * silently disabled a limit. Every key is now a real column.
 */
export const PlanFeaturesField: Field = {
  name: 'features',
  type: 'group',
  admin: {
    description:
      'What this plan permits. Leave a number empty for unlimited. The limits and the ' +
      'watermark are enforced in code; the two marketplace flags are read but not yet gated.',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'maxInvitations',
          type: 'number',
          min: 0,
          admin: { width: '33%', placeholder: 'Unlimited' },
        },
        {
          name: 'maxTemplates',
          type: 'number',
          min: 0,
          admin: { width: '33%', placeholder: 'Unlimited' },
        },
        {
          name: 'storageMb',
          type: 'number',
          min: 0,
          label: 'Storage (MB)',
          admin: { width: '33%', placeholder: 'Unlimited' },
        },
      ],
    },
    {
      name: 'maxBlocks',
      type: 'number',
      min: 0,
      label: 'Saved blocks',
      admin: {
        placeholder: 'Unlimited',
        description:
          'Reusable sections a space may save. Every customer can save blocks, not just ' +
          'designers, so this is the ceiling on an ordinary editing action.',
      },
    },
    {
      name: 'seats',
      type: 'number',
      min: 1,
      defaultValue: 1,
      admin: {
        description:
          'Members allowed in a shared team on this plan. Personal spaces are always one seat.',
      },
    },
    {
      name: 'removeWatermark',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Published invitations render without the Undangon badge.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'maxGuests',
          type: 'number',
          min: 0,
          label: 'Guests per invitation',
          defaultValue: 0,
          admin: {
            width: '50%',
            placeholder: 'Unlimited',
            description:
              'Saved guests per invitation. 0 disables the guest list entirely — those ' +
              'customers still get the message composer, they just type a name at a time ' +
              'and nothing is stored.',
          },
        },
        {
          name: 'guestCheckin',
          type: 'checkbox',
          defaultValue: false,
          label: 'QR check-in',
          admin: {
            width: '50%',
            description: 'Lets the host mint an usher link and scan guests in at the door.',
          },
        },
      ],
    },
    {
      name: 'marketplaceAccess',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Unlocks marketplace templates listed as “included”.' },
    },
    {
      name: 'canSellTemplates',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Lets this team list templates for sale in the marketplace.' },
    },
  ],
}

/**
 * The stored shape, as Payload generates it: every field optional and nullable,
 * because a `group` on an existing row may predate any of its members.
 */
export type StoredPlanFeatures = {
  [K in keyof PlanEntitlements]?: PlanEntitlements[K] | null
}

/**
 * A plan's kind, defaulting to `individual`.
 *
 * `individual` is the safe reading of an unset value: it is the one that
 * *refuses* a shared team, so an unlabelled row can never be sold as something
 * it is not. The migration back-fills every existing row from `seats > 1`, so
 * this default is a belt rather than a policy.
 */
export const planKind = (plan?: { kind?: string | null } | null): PlanKind =>
  plan?.kind === 'team' ? 'team' : 'individual'

/**
 * Why this plan cannot cover this space, or `null` if it can.
 *
 * The whole rule in one function, because four callers ask it — both plan
 * branches of `POST /orders/request`, `provisionSubscription`, and the
 * `subscriptions` guard — and a rule spelled out four times is a rule that
 * eventually means four things.
 *
 * Structural parameter rather than `Plan`, matching `StoredPlanFeatures`: this
 * module deliberately does not depend on the generated types.
 */
export const planSpaceMismatch = (
  plan: { name?: string | null; kind?: string | null },
  isPersonal: boolean,
): string | null => {
  const name = plan.name ?? 'That plan'
  const kind = planKind(plan)

  if (isPersonal && kind === 'team') {
    return `${name} is a team plan and needs a shared team. Create a team to buy it, or choose an individual plan for your personal space.`
  }
  if (!isPersonal && kind === 'individual') {
    return `${name} is an individual plan and cannot cover a shared team. Choose a team plan for this space.`
  }
  return null
}

/** Narrows a stored plan's `features` group to the entitlement shape, filling gaps. */
export const planEntitlements = (
  features?: StoredPlanFeatures | null,
): PlanEntitlements => ({
  maxInvitations: features?.maxInvitations ?? null,
  maxTemplates: features?.maxTemplates ?? null,
  maxBlocks: features?.maxBlocks ?? null,
  storageMb: features?.storageMb ?? null,
  seats: features?.seats ?? 1,
  removeWatermark: Boolean(features?.removeWatermark),
  // `null` means unlimited here too — the same reading as every sibling limit,
  // because two numeric fields on one form that disagree about what "empty"
  // means is a trap for whoever edits a plan next. `0` is the disabled state,
  // and the field's `defaultValue: 0` plus a migration back-fill is what keeps
  // plans written before the guest list from silently becoming unlimited.
  maxGuests: features?.maxGuests ?? null,
  guestCheckin: Boolean(features?.guestCheckin),
  marketplaceAccess: Boolean(features?.marketplaceAccess),
  canSellTemplates: Boolean(features?.canSellTemplates),
})
