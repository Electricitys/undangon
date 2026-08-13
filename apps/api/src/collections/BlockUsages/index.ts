import type { CollectionConfig } from 'payload'
import { adminOnly, teamScopedRead } from '@/utils/content-access'

/** Which entitlement let this use happen — the basis for a royalty split. */
export const BLOCK_USAGE_VIA = ['free', 'plan', 'purchase'] as const

export type BlockUsageVia = (typeof BLOCK_USAGE_VIA)[number]

/**
 * Append-only ledger: someone dropped someone else's block into their design.
 *
 * The block analogue of `template-usages`, and it exists for the same reason: a
 * block is **copied** into the host project on insert, so the finished invitation
 * carries no durable trace of which block it came from or which entitlement
 * justified it. Miss a month of these rows and that month's royalties are
 * unknowable — there is nothing to reconstruct them from.
 *
 * It matters more here than it does for templates. A template is used once per
 * invitation; a customer mixing blocks may pull six sections from four designers
 * into one page, and the split between those four exists nowhere else.
 *
 * Written by `POST /blocks/use/:id` and by nothing else. Create is admin-only over
 * HTTP so only a server-side caller running with `overrideAccess` can append.
 */
export const BlockUsages: CollectionConfig = {
  slug: 'block-usages',
  admin: {
    group: 'Billing',
    useAsTitle: 'id',
    defaultColumns: ['block', 'designerTeam', 'team', 'via', 'createdAt'],
    description: 'Attribution ledger for block revenue sharing. Append-only.',
  },
  access: {
    // A designer needs to see uses of their own blocks (that is the earnings
    // report); seeing their own team's rows is harmless and makes the join
    // debuggable.
    read: teamScopedRead(['designerTeam', 'team']),
    create: adminOnly,
    // Append-only: a ledger you can edit is not a ledger.
    update: () => false,
    delete: adminOnly,
  },
  fields: [
    {
      // Deliberately **not** `required`, here and on every relationship below.
      // Payload emits `ON DELETE SET NULL` for every relationship, so a required
      // one makes the parent undeletable: the database refuses to null a NOT NULL
      // column and the delete fails with an opaque SQL error. A ledger has to
      // outlive what it points at — the alternative is that a designer with one
      // sold block can never be removed, and neither can their personal team.
      name: 'block',
      type: 'relationship',
      relationTo: 'blocks',
      index: true,
    },
    {
      // Which pack justified this use, when one did.
      //
      // Needed because a pack licence is resolved live rather than fanned out
      // into block licences, so at royalty time there is otherwise no way to tell
      // a block bought on its own from the same block reached through a bundle —
      // and those are priced differently by definition. Null on a direct or free
      // use.
      name: 'blockPack',
      type: 'relationship',
      relationTo: 'block-packs',
      index: true,
    },
    {
      name: 'designerTeam',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { description: "The block's owning team at the time of use." },
    },
    {
      // Two host columns rather than a polymorphic one: a block can be dropped
      // into a customer's invitation *or* into a designer's own template, and a
      // royalty report has to be able to tell those apart — the second is a
      // designer building on another designer's work, which is a different
      // conversation from a customer using it once.
      name: 'hostInvitation',
      type: 'relationship',
      relationTo: 'invitations',
      index: true,
    },
    {
      name: 'hostTemplate',
      type: 'relationship',
      relationTo: 'templates',
      index: true,
    },
    {
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { description: 'The team that used it.' },
    },
    {
      name: 'via',
      type: 'select',
      options: [...BLOCK_USAGE_VIA],
      defaultValue: 'free',
      required: true,
      index: true,
    },
    {
      name: 'planSlug',
      type: 'text',
      admin: {
        description: "The user's plan at the time — frozen, because plans get renamed.",
      },
    },
  ],
}
