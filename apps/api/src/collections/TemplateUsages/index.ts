import type { CollectionConfig } from 'payload'
import { adminOnly, teamScopedRead } from '@/utils/content-access'

/** Which entitlement let this use happen — the basis for a royalty split. */
export const TEMPLATE_USAGE_VIA = ['free', 'plan', 'purchase'] as const

export type TemplateUsageVia = (typeof TEMPLATE_USAGE_VIA)[number]

/**
 * Append-only ledger: someone started an invitation from someone's template.
 *
 * This exists now, before there is anything to pay out, because it is the one
 * part of revenue sharing that **cannot be reconstructed later**. Copy-on-use
 * snapshots the template, so an invitation created today leaves no durable
 * trace of *which entitlement* justified it (`invitations.template` records the
 * provenance but not whether the customer was on a paid plan at the time). Miss
 * a month of these and that month's royalties are unknowable.
 *
 * Written by `POST /invitations/from-template` — the server-side copy-on-use
 * endpoint — and by nothing else. Create is admin-only over HTTP so only a
 * server-side caller running with `overrideAccess` can append.
 *
 * `block-usages` is the same table for the other sellable unit, and is separate
 * rather than polymorphic because a royalty report has to be able to tell a whole
 * template's use from one section of one.
 */
export const TemplateUsages: CollectionConfig = {
  slug: 'template-usages',
  admin: {
    group: 'Billing',
    useAsTitle: 'id',
    defaultColumns: ['template', 'designerTeam', 'team', 'via', 'createdAt'],
    description: 'Attribution ledger for marketplace revenue sharing. Append-only.',
  },
  access: {
    // A designer needs to see uses of their own templates (that is the earnings
    // report); a customer needs nothing here, but seeing their own team's rows
    // is harmless and makes the join debuggable.
    read: teamScopedRead(['designerTeam', 'team']),
    create: adminOnly,
    // Append-only: a ledger you can edit is not a ledger.
    update: () => false,
    delete: adminOnly,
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
      name: 'template',
      type: 'relationship',
      relationTo: 'templates',
      index: true,
    },
    {
      name: 'designerTeam',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { description: "The template's owning team at the time of use." },
    },
    { name: 'invitation', type: 'relationship', relationTo: 'invitations', index: true },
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
      options: [...TEMPLATE_USAGE_VIA],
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
