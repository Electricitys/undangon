import type { CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { SlugField } from '@/fields/slug-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import { makeListingField } from '@/marketplace/listing-fields'
import { CONTENT_VISIBILITIES } from '@/marketplace/visibility'
import {
  contentCreate,
  contentManage,
  contentRead,
} from '@/utils/content-access'
import { BlockPackPublishHandler } from './endpoints/block-pack-publish'
import { BlockPackListingHandler } from './endpoints/block-pack-listing'
import {
  BlockPackMarketplaceDetailHandler,
  BlockPacksMarketplaceHandler,
} from './endpoints/block-packs-marketplace'
import { OwnerField } from '@/fields/owner-field'

/**
 * A **block pack**: a matching set of blocks sold as one purchase.
 *
 * Exists because the economics of single blocks are bad for everyone. A designer
 * who has built a coherent cover, gallery, RSVP and footer in one visual language
 * is selling a *look*, and pricing each piece separately both undersells it and
 * invites a customer to assemble something that does not hang together.
 *
 * ### Membership is resolved live, not fanned out
 * Buying a pack writes **one** licence row, against the pack. `licensedBlockIds`
 * then unions "blocks I hold a licence for" with "blocks belonging to a pack I
 * hold a licence for". The alternative — issuing N block licences at purchase —
 * looks equivalent and is not:
 *
 * - Provisioning stays one row, so the idempotency that makes a double
 *   "mark paid" safe is the same unique key every other purchase uses.
 * - A designer who adds a block to a pack later gives it to everyone who already
 *   bought that pack. With a fan-out, past buyers would silently get less than
 *   new ones and there would be nothing to reconcile against.
 *
 * The second is a deliberate product decision, not a side effect. It is the
 * designer's own pack, so growing it is their call — and "the pack keeps growing"
 * is a reason to buy one.
 *
 * There is no quota on packs. A pack holds no design of its own — it is a list of
 * blocks that are already counted — so capping it would cap the *offer* rather
 * than the storage, and `canSellTemplates` already gates who can make an offer.
 */
export const BlockPacks: CollectionConfig = {
  slug: 'block-packs',
  // "Packs", not "Block Packs": the sidebar group already says Content and the
  // entry sits directly under Blocks, so the prefix is noise.
  labels: { singular: 'Pack', plural: 'Packs' },
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'visibility', 'team'],
  },
  versions: {
    maxPerDoc: 10,
  },
  access: {
    read: contentRead({ allowPublic: true }),
    create: contentCreate,
    update: contentManage,
    delete: contentManage,
  },
  hooks: {
    beforeChange: [attachTeamBeforeChange],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'text' },
    SlugField({ basedOn: 'title', unique: true }),
    {
      name: 'visibility',
      type: 'select',
      options: [...CONTENT_VISIBILITIES],
      defaultValue: 'private',
    },
    {
      // The shop window. A pack has no page of its own, so unlike a template
      // there is no generated thumbnail to fall back on — the listing validator
      // requires this one.
      name: 'coverAsset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      // Deliberately **not** `required`, like every other ledger-adjacent
      // relationship here: Payload emits `ON DELETE SET NULL`, so a required
      // member would make a block undeletable once it joined a pack.
      //
      // A member leaving the pack therefore *removes* it from what buyers get,
      // which is the honest behaviour: the block is gone, and a licence that
      // still granted it would grant nothing.
      name: 'blocks',
      type: 'relationship',
      relationTo: 'blocks',
      hasMany: true,
      admin: {
        description:
          'What the buyer gets. Adding a block later gives it to everyone who already bought this pack.',
      },
    },
    { name: 'meta', type: 'json', defaultValue: {} },
    makeListingField({ itemLabel: 'pack' }),
    TagsField({ defaultValue: ['block-pack'] }),
    OwnerField(),
    { name: 'team', type: 'relationship', relationTo: 'teams', index: true },
  ],
  endpoints: [
    {
      path: '/publish/:id',
      method: 'patch',
      handler: BlockPackPublishHandler,
    },
    {
      path: '/listing/:id',
      method: 'patch',
      handler: BlockPackListingHandler,
    },
    {
      path: '/marketplace',
      method: 'get',
      handler: BlockPacksMarketplaceHandler,
    },
    {
      path: '/marketplace/:slug',
      method: 'get',
      handler: BlockPackMarketplaceDetailHandler,
    },
  ],
}
