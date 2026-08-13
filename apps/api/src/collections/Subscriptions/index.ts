import type { CollectionConfig } from 'payload'
import { relId } from '@/utils/rel-id'
import { authNormalize } from '@/utils/user-normalize'
import { canManageSubscription, canReadSubscription } from './access'
import {
  SUBSCRIPTION_SOURCES,
  SUBSCRIPTION_STATUSES,
  subscriptionActiveKey,
} from './statuses'
import { assertPlanFitsSpace } from './plan-fit'

/**
 * A team's current plan.
 *
 * The billable subject is the **team**, never the user, because a personal
 * space is already a real team (`isPersonal`, unique `personalKey`) and every
 * content row carries `team`. One row therefore covers both solo and shared use
 * with a single resolution path, and seats are a plain comparison against
 * `teams.members`. Hanging this off `users` would fork every quota check into
 * "whose plan applies to this team's content?".
 *
 * Nothing reads this collection directly except `utils/entitlements.ts` — go
 * through `resolveTeamEntitlements` so the fallback chain and lazy expiry apply.
 */
export const Subscriptions: CollectionConfig = {
  slug: 'subscriptions',
  admin: {
    group: 'Billing',
    useAsTitle: 'activeKey',
    defaultColumns: ['team', 'plan', 'status', 'currentPeriodEnd'],
    description: 'Granted by admins, or provisioned when an order is marked paid.',
  },
  access: {
    read: canReadSubscription,
    create: canManageSubscription,
    update: canManageSubscription,
    delete: canManageSubscription,
  },
  hooks: {
    beforeChange: [
      ({ data, req, operation }) => {
        if (operation === 'create') {
          const uid = authNormalize(req.user)?.user?.id
          if (uid && !data.grantedBy) data.grantedBy = uid
          if (!data.startsAt) data.startsAt = new Date().toISOString()
        }

        // Derived, never client-supplied — see `subscriptionActiveKey`.
        const teamId = relId(data.team)
        data.activeKey = teamId ? subscriptionActiveKey(teamId, data.status) : null

        if (data.status === 'canceled' && !data.canceledAt) {
          data.canceledAt = new Date().toISOString()
        }

        return data
      },
      // After the key-deriving hook: this one only reads, and putting it second
      // keeps the derivation above it unconditional.
      assertPlanFitsSpace,
    ],
  },
  fields: [
    {
      // Deliberately **not** `required`. Payload emits `ON DELETE SET NULL` for every
      // relationship, so a required one makes the parent undeletable: the database
      // refuses to null a NOT NULL column and the delete fails with an opaque SQL
      // error. That is the wrong trade for a record of something that happened — a
      // ledger has to outlive what it points at, and the alternative is that a team
      // with one order can never be removed (which includes a user's personal team,
      // and therefore the user).
      // `activeKey` derives to null without a team, and `resolveTeamEntitlements`
      // falls through to the default plan without one — both degrade to "no
      // subscription", which is the safe answer.
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
    },
    {
      name: 'plan',
      type: 'relationship',
      relationTo: 'plans',
    },
    {
      name: 'status',
      type: 'select',
      options: [...SUBSCRIPTION_STATUSES],
      defaultValue: 'active',
      required: true,
      index: true,
    },
    {
      // Derived `team:<id>` while live, null otherwise. The unique index is what
      // physically prevents two live subscriptions on one team.
      name: 'activeKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
    },
    {
      name: 'seats',
      type: 'number',
      min: 1,
      admin: {
        description: "Overrides the plan's seat count for this team. Leave empty to inherit.",
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'startsAt', type: 'date', admin: { width: '50%' } },
        {
          name: 'currentPeriodEnd',
          type: 'date',
          index: true,
          admin: {
            width: '50%',
            description: 'Empty means perpetual. A past date is treated as expired on read.',
          },
        },
      ],
    },
    { name: 'canceledAt', type: 'date', admin: { readOnly: true } },
    {
      name: 'source',
      type: 'select',
      options: [...SUBSCRIPTION_SOURCES],
      defaultValue: 'manual',
    },
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'orders',
      admin: { description: 'The paid order that provisioned this, if any.' },
    },
    {
      name: 'note',
      type: 'textarea',
      admin: { description: 'Operator record — how this was paid for, or why it was comped.' },
    },
    {
      name: 'grantedBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
  ],
}
