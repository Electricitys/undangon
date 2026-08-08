import type { Field, FieldAccess } from 'payload'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { DEFAULT_PLATFORM_SHARE_PERCENT } from '@/collections/Orders/statuses'
import { LISTING_MODELS, LISTING_STATUSES } from './listing'

/**
 * Admin-only *field* access, mirroring `media.scope`.
 *
 * Field-level rather than endpoint-level because the danger is a plain
 * `PATCH /templates/:id` with `listing.status: 'listed'` in the body: without
 * this, a designer could approve their own submission and set their own revenue
 * share. The review endpoint runs with `overrideAccess` and authorizes the
 * transition itself.
 */
const adminField: FieldAccess = ({ req }) =>
  isAdmin(authNormalize(req.user)?.user?.roles)

/**
 * Marketplace terms for a template.
 *
 * A group rather than top-level columns so `listing` is absent-able: a template
 * that predates the marketplace has no listing, and `resolveTemplateAccess` reads
 * that as `free` — nothing in the existing catalog changes meaning.
 */
export const ListingField: Field = {
  name: 'listing',
  type: 'group',
  admin: {
    description:
      'Marketplace terms. Reviewed by an operator — `PATCH /templates/listing/:id` is the only writer of `status`.',
  },
  fields: [
    {
      name: 'status',
      type: 'select',
      options: [...LISTING_STATUSES],
      defaultValue: 'none',
      index: true,
      // Written only through the review endpoint. See `adminField` above.
      access: { create: adminField, update: adminField },
      admin: { description: 'Designers submit; operators approve. Not directly editable.' },
    },
    {
      name: 'model',
      type: 'select',
      options: [...LISTING_MODELS],
      defaultValue: 'free',
      index: true,
      admin: {
        description:
          'free = anyone · included = unlocked by a paid plan · exclusive = bought per template',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'priceCents',
          type: 'number',
          min: 0,
          defaultValue: 0,
          admin: {
            width: '50%',
            description: 'Minor units, `exclusive` only. Rp 25.000 is 2500000.',
          },
        },
        { name: 'currency', type: 'text', defaultValue: 'IDR', admin: { width: '50%' } },
      ],
    },
    {
      name: 'revenueSharePercent',
      type: 'number',
      min: 0,
      max: 100,
      defaultValue: DEFAULT_PLATFORM_SHARE_PERCENT,
      access: { create: adminField, update: adminField },
      admin: {
        description:
          "The *platform's* cut, in percent. Admin-only: it is the deal, not a designer preference.",
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'submittedAt', type: 'date', admin: { width: '50%', readOnly: true } },
        { name: 'listedAt', type: 'date', admin: { width: '50%', readOnly: true } },
      ],
    },
    {
      name: 'reviewNote',
      type: 'textarea',
      access: { create: adminField, update: adminField },
      admin: {
        description:
          'Shown to the designer when a submission is rejected or delisted. Say what to fix.',
      },
    },
  ],
}
