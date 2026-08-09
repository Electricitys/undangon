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

/** Who a plan is pitched at. Groups the columns on the public pricing page. */
export const PLAN_AUDIENCES = ['customer', 'team', 'designer'] as const

export type PlanAudience = (typeof PLAN_AUDIENCES)[number]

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
 * **Seven of these nine are enforced today** — the three content limits, `seats`,
 * `removeWatermark`, `maxGuests` and `guestCheckin`, by the quota hooks,
 * `resolveWatermark` and the check-in endpoints. `marketplaceAccess` and
 * `canSellTemplates` are read only by display code (`/billing`, `/pricing`)
 * until the marketplace ships; they are here now so a plan's shape does not
 * change under existing subscribers later. Do not put either on a public page as
 * a promise before its gate exists.
 *
 * `null` on a numeric limit means unlimited, not zero.
 */
export type PlanEntitlements = {
  maxInvitations: number | null
  maxTemplates: number | null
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
  /** Phase 2 — unlocks `listing.model: 'included'` marketplace templates. */
  marketplaceAccess: boolean
  /** Phase 2 — lets a designer list templates for sale. */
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
 * Whether a plan is a *team* plan — one a shared space may be bought on.
 *
 * Derived from the seat count rather than `audience` or a separate checkbox,
 * because `seats` is the number that is actually enforced. A marketing label
 * could read "Team" while granting one seat, and selling that would create a
 * space nobody can ever be invited into — the exact class of promise the project
 * rule about un-backed claims exists to prevent. More than one seat *is* what
 * "shared" means here, so the two cannot drift apart.
 */
export const isTeamPlan = (features?: StoredPlanFeatures | null): boolean =>
  planEntitlements(features).seats > 1

/** Narrows a stored plan's `features` group to the entitlement shape, filling gaps. */
export const planEntitlements = (
  features?: StoredPlanFeatures | null,
): PlanEntitlements => ({
  maxInvitations: features?.maxInvitations ?? null,
  maxTemplates: features?.maxTemplates ?? null,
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
