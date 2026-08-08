import type { CollectionConfig } from 'payload'
import { adminOnly, teamScopedRead } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'

/**
 * How a team came to hold a template.
 *
 * `plan` licenses are not stored — a plan grant is evaluated live from the
 * team's entitlements, so it disappears the moment the subscription lapses.
 * Only durable grants land here: something bought, or something given.
 */
export const LICENSE_KINDS = ['purchase', 'grant'] as const

export type LicenseKind = (typeof LICENSE_KINDS)[number]

export const LICENSE_STATUSES = ['active', 'revoked'] as const

/**
 * Derived uniqueness key — non-null only while active, so a team cannot
 * accumulate duplicate live licenses for one template (a double "mark paid" is
 * exactly the race this closes). Same idiom as `teams.personalKey` and
 * `subscriptions.activeKey`.
 */
export const licenseKey = (
  teamId: number | string,
  templateId: number | string,
  status?: string | null,
): string | null => (status === 'active' ? `team:${teamId}:template:${templateId}` : null)

/**
 * A durable entitlement to use one template.
 *
 * The marketplace has two business models — templates included with a
 * subscription, and templates sold individually — but only **one** entitlement
 * question: may this team use this template? A stored license answers it for
 * purchases and gifts; `plan.features.marketplaceAccess` answers it for included
 * templates.
 *
 * Written today only by the order-paid provisioning path, and **read by nothing
 * yet** — the reader is the entitlement check inside the server-side copy-on-use
 * endpoint the marketplace needs. When that lands it should ask one function that
 * consults both sources, so no caller has to know which of the two applied.
 */
export const Licenses: CollectionConfig = {
  slug: 'licenses',
  admin: {
    useAsTitle: 'licenseKey',
    defaultColumns: ['team', 'template', 'kind', 'status'],
  },
  access: {
    read: teamScopedRead(),
    // Issued by the order-paid provisioning path or by an admin. Never by a buyer.
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  hooks: {
    beforeChange: [
      ({ data, req, operation }) => {
        if (operation === 'create') {
          const uid = authNormalize(req.user)?.user?.id
          if (uid && !data.grantedBy) data.grantedBy = uid
        }
        const teamId = relId(data.team)
        const templateId = relId(data.template)
        data.licenseKey =
          teamId && templateId ? licenseKey(teamId, templateId, data.status) : null
        return data
      },
    ],
  },
  fields: [
      // Deliberately **not** `required`. Payload emits `ON DELETE SET NULL` for every
      // relationship, so a required one makes the parent undeletable: the database
      // refuses to null a NOT NULL column and the delete fails with an opaque SQL
      // error. That is the wrong trade for a record of something that happened — a
      // ledger has to outlive what it points at, and the alternative is that a team
      // with one order can never be removed (which includes a user's personal team,
      // and therefore the user).
    // Losing either clears `licenseKey`, so the licence simply stops granting
    // anything — correct, because the thing it granted is gone.
    { name: 'team', type: 'relationship', relationTo: 'teams', index: true },
    { name: 'template', type: 'relationship', relationTo: 'templates', index: true },
    {
      name: 'licenseKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
    },
    {
      name: 'kind',
      type: 'select',
      options: [...LICENSE_KINDS],
      defaultValue: 'purchase',
      required: true,
    },
    {
      name: 'status',
      type: 'select',
      options: [...LICENSE_STATUSES],
      defaultValue: 'active',
      required: true,
      index: true,
    },
    { name: 'order', type: 'relationship', relationTo: 'orders' },
    {
      name: 'expiresAt',
      type: 'date',
      admin: { description: 'Empty means perpetual — the normal case for a purchase.' },
    },
    { name: 'grantedBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
    { name: 'note', type: 'textarea' },
  ],
}
