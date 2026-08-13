import type { CollectionConfig } from 'payload'
import { canManagePlan, canReadPlan } from './access'
import {
  PLAN_AUDIENCES,
  PLAN_INTERVALS,
  PLAN_KINDS,
  PlanFeaturesField,
  planEntitlements,
  type StoredPlanFeatures,
} from './features'
import { PlansPublicHandler } from './endpoints/plans-public'

export const Plans: CollectionConfig = {
  slug: 'plans',
  admin: {
    group: 'Billing',
    useAsTitle: 'name',
    defaultColumns: ['name', 'kind', 'interval', 'priceCents', 'isActive', 'isPublic'],
    description:
      'The price list. `features` is enforced in code; `marketingFeatures` is copy only.',
  },
  // Drafts were deliberately dropped in the billing rework: `isActive` and
  // `isPublic` already decide whether a tier is on sale and whether it is
  // advertised, and a third publish axis (`_status`) was worse than redundant —
  // Payload defaults a new draft-enabled document to `_status: 'draft'`, so the
  // seeded free tier would have been invisible to the very lookup that resolves
  // a team's fallback plan.
  access: {
    read: canReadPlan,
    create: canManagePlan,
    update: canManagePlan,
    delete: canManagePlan,
  },
  hooks: {
    afterChange: [
      // `isDefault` is a singleton flag, not a per-row opinion: it names the
      // plan a team falls back to with no subscription, and two of them would
      // make entitlements depend on row order. Derived rather than validated,
      // so setting it on a new plan simply moves it.
      async ({ doc, req, operation, context }) => {
        if (!doc?.isDefault || context?.syncingPlanDefault) return doc
        if (operation !== 'create' && operation !== 'update') return doc

        const others = await req.payload.find({
          collection: 'plans',
          where: {
            and: [{ isDefault: { equals: true } }, { id: { not_equals: doc.id } }],
          },
          limit: 100,
          depth: 0,
          overrideAccess: true,
          req,
        })

        for (const other of others.docs) {
          await req.payload.update({
            collection: 'plans',
            id: other.id,
            data: { isDefault: false },
            overrideAccess: true,
            context: { syncingPlanDefault: true },
            req,
          })
        }

        return doc
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, admin: { width: '50%' } },
        {
          name: 'slug',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          admin: {
            width: '50%',
            description: 'Stable identifier. Referenced by seeds — do not rename casually.',
          },
        },
      ],
    },
    {
      name: 'tagline',
      type: 'text',
      admin: { description: 'One line under the plan name on the pricing page.' },
    },
    { name: 'description', type: 'textarea' },
    {
      type: 'row',
      fields: [
        {
          // The enforced axis. `audience` beside it is presentation only — see
          // the note on `PLAN_KINDS`.
          name: 'kind',
          type: 'select',
          options: [...PLAN_KINDS],
          defaultValue: 'individual',
          // Not `required`. The default fills every insert and `planKind()` reads
          // an unset value as `individual` by design, so the only thing `required`
          // would add is a NOT NULL constraint — bought by forcing `kind` into the
          // create-data type at every call site, including a dozen fixtures whose
          // subject is something else entirely.
          admin: {
            width: '33%',
            description:
              'Which space may hold this plan. A personal space takes an individual ' +
              'plan; a shared team takes a team plan.',
          },
          validate: (value: unknown, { siblingData }: { siblingData?: unknown }) => {
            // Payload merges the stored document into `siblingData` before
            // validating, so this still sees `features.seats` on a partial update
            // naming only `kind` — and it runs on every write, so lowering the
            // seat count on an existing team plan is caught too. That pairing is
            // the whole reason an explicit label is safe: it cannot outlive the
            // number it claims.
            const features = (siblingData as { features?: StoredPlanFeatures } | undefined)
              ?.features
            if (value === 'team' && planEntitlements(features).seats <= 1) {
              return 'A team plan must include more than one seat. Raise “Seats” above 1, or set this to Individual.'
            }
            return true
          },
        },
        {
          name: 'audience',
          type: 'select',
          options: [...PLAN_AUDIENCES],
          defaultValue: 'customer',
          admin: {
            width: '33%',
            description: 'Which pricing-page column. Presentation only.',
          },
        },
        {
          name: 'interval',
          type: 'select',
          options: [...PLAN_INTERVALS],
          defaultValue: 'free',
          admin: { width: '33%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'priceCents',
          type: 'number',
          defaultValue: 0,
          min: 0,
          admin: {
            width: '50%',
            description: 'Minor units. IDR has no subunit in practice — 49000 rupiah = 4900000.',
          },
        },
        {
          name: 'currency',
          type: 'text',
          defaultValue: 'IDR',
          admin: { width: '50%' },
        },
      ],
    },
    {
      /**
       * What one extra seat costs on top of this plan.
       *
       * A price, not an entitlement, so it lives here rather than in `features` —
       * that group is the contract the quota hooks enforce, and nothing enforces a
       * price. Leaving it empty is meaningful: **a plan with no seat price cannot
       * have seats bought against it**, which is how the Free and Personal tiers
       * stay out of seat purchasing without a second flag.
       */
      name: 'seatPriceCents',
      type: 'number',
      min: 0,
      admin: {
        description:
          'Minor units, per extra seat. Leave empty to disable buying seats on this plan.',
      },
    },
    PlanFeaturesField,
    {
      name: 'marketingFeatures',
      type: 'array',
      labels: { singular: 'Bullet', plural: 'Bullets' },
      admin: {
        description:
          'Displayed on the pricing page. NOT enforced — never list a capability here that ' +
          'no code checks.',
      },
      fields: [{ name: 'label', type: 'text', required: true }],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'isActive',
          type: 'checkbox',
          defaultValue: true,
          admin: { width: '25%', description: 'Available to subscribe to.' },
        },
        {
          name: 'isPublic',
          type: 'checkbox',
          defaultValue: true,
          admin: { width: '25%', description: 'Advertised on /pricing.' },
        },
        {
          name: 'isDefault',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            width: '25%',
            description: 'The plan a team gets with no subscription. Only one may hold this.',
          },
        },
        { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { width: '25%' } },
      ],
    },
    {
      name: 'badge',
      type: 'text',
      admin: { description: 'e.g. “Most Popular”. Purely decorative.' },
    },
  ],
  endpoints: [
    {
      // Anonymous price list for the marketing pages.
      path: '/public',
      method: 'get',
      handler: PlansPublicHandler,
    },
  ],
}
