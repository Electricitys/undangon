import type { CollectionConfig } from 'payload'
import { adminOnly, teamScopedRead } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import type { MarketplaceKind } from '@/marketplace/kinds'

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
 * accumulate duplicate live licenses for one item (a double "mark paid" is
 * exactly the race this closes). Same idiom as `teams.personalKey` and
 * `subscriptions.activeKey`.
 *
 * The `kind` segment is what lets one table license every sellable thing. The
 * format is unchanged for templates — existing rows already read
 * `team:<t>:template:<id>` — so widening this took no data migration, only new
 * columns.
 */
export const licenseKey = (
  teamId: number | string,
  kind: MarketplaceKind,
  itemId: number | string,
  status?: string | null,
): string | null => (status === 'active' ? `team:${teamId}:${kind}:${itemId}` : null)

/**
 * The item a licence row points at, whichever kind it is.
 *
 * Exactly one of the columns is set. Reading it back needs the kind as well as
 * the id, so this returns both rather than making every caller re-derive it.
 */
export const licensedItem = (licence: {
  template?: unknown
  block?: unknown
  blockPack?: unknown
}): { kind: MarketplaceKind; id: number } | null => {
  const templateId = relId(licence.template)
  if (templateId) return { kind: 'template', id: templateId }
  const blockId = relId(licence.block)
  if (blockId) return { kind: 'block', id: blockId }
  const packId = relId(licence.blockPack)
  if (packId) return { kind: 'block-pack', id: packId }
  return null
}

/**
 * A durable entitlement to use one marketplace item — a template or a block.
 *
 * The marketplace has three sale models but only **one** entitlement question:
 * may this team use this thing? A stored license answers it for purchases and
 * gifts; `plan.features.marketplaceAccess` answers it for `included` items; and
 * `free` needs no record at all. Nothing else grants a licence — the order-paid
 * provisioning path and an admin are the only writers.
 *
 * Read by `licensedTemplateIds` and `licensedBlockIds`, which is where the three
 * sources are collapsed back into one answer so no caller has to know which
 * applied.
 *
 * **One row, one item, one kind.** `template` and `block` are mutually exclusive
 * — `licensedItem` reads back whichever is set — rather than a polymorphic column,
 * because the entitlement resolvers query by kind (`{ block: { exists: true } }`)
 * and a polymorphic relationship cannot be indexed usefully for that.
 */
export const Licenses: CollectionConfig = {
  slug: 'licenses',
  admin: {
    group: 'Billing',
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
        const item = licensedItem(data)
        data.licenseKey =
          teamId && item ? licenseKey(teamId, item.kind, item.id, data.status) : null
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
    { name: 'block', type: 'relationship', relationTo: 'blocks', index: true },
    {
      // A pack licence grants every block in the pack, resolved **live** at
      // entitlement time rather than fanned out into N block licences here. See
      // `BlockPacks/index.ts` for why, and `licensedBlockIds` for the union.
      name: 'blockPack',
      type: 'relationship',
      relationTo: 'block-packs',
      index: true,
    },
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
