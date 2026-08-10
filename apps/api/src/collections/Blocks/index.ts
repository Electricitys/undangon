import type { CollectionConfig } from 'payload'
import { TagsField } from '@/fields/tags-field'
import { SlugField } from '@/fields/slug-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import { enforceBlockQuota } from '@/utils/quota-hooks'
import { makeListingField } from '@/marketplace/listing-fields'
import { CONTENT_VISIBILITIES } from '@/marketplace/visibility'
import { canCreateBlock, canDeleteBlock, canReadBlock, canUpdateBlock } from './access'
import { canReadBlockContent } from './content-access'
import { BlockFragmentSchema, EMPTY_BLOCK_FRAGMENT } from './fragment-schema'
import { BLOCK_ROLES } from './roles'
import { BlocksUpdateByIdHandler } from './endpoints/blocks-update'
import { BlockPublishHandler } from './endpoints/block-publish'
import { BlockListingHandler } from './endpoints/block-listing'
import { BlocksLibraryHandler } from './endpoints/blocks-library'
import { BlockUseHandler } from './endpoints/block-use'
import {
  BlockMarketplaceDetailHandler,
  BlocksMarketplaceHandler,
} from './endpoints/blocks-marketplace'

/**
 * A **block**: one ready-to-drop section of an invitation — a cover, a gallery, an
 * RSVP form, a footer — that a customer mixes and matches into their own design.
 *
 * The second sellable unit in the marketplace, alongside templates, and it rides
 * the same rails: the same `listing` group, the same three sale models, the same
 * `orders → licenses` provisioning, the same append-only usage ledger. What
 * differs is the *unit*. A template is all-or-nothing; a block lets a customer take
 * one designer's cover and another's RSVP, and lets a designer with one excellent
 * gallery section sell it.
 *
 * Two structural decisions worth knowing before editing anything here:
 *
 * - **Anyone may create a block; only designers may sell one.** Saving a section
 *   for reuse across your own invitations is an ordinary editing convenience, so
 *   `create` is `contentCreate` like any other content. The selling gate lives in
 *   `endpoints/block-listing.ts`, where the role and the plan are both checked.
 * - **`content` is gated at field level, not collection level.** That is what lets
 *   the editor's library panel advertise every listed block — title, role, cover,
 *   price — while withholding the design itself. See `content-access.ts`.
 *
 * This collection previously existed as unused scaffolding with no access control
 * and a schema that stored `content` as an HTML string. Both were rewritten; see
 * `fragment-schema.ts` for why the string form is not merely worse but fatal.
 */
export const Blocks: CollectionConfig = {
  slug: 'blocks',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'role', 'visibility', 'team'],
  },
  versions: {
    maxPerDoc: 10,
  },
  access: {
    read: canReadBlock,
    create: canCreateBlock,
    update: canUpdateBlock,
    delete: canDeleteBlock,
  },
  hooks: {
    // Quota after team resolution — see the note in `utils/quota-hooks.ts`.
    beforeChange: [attachTeamBeforeChange, enforceBlockQuota],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      name: 'description',
      type: 'text',
    },
    SlugField({
      basedOn: 'title',
      unique: true,
    }),
    {
      // The single authority on whether a block is publicly reachable. The
      // library feed, the shop and `contentRead` all read this column, and
      // `PATCH /blocks/publish/:id` is the only thing that should write it.
      name: 'visibility',
      type: 'select',
      options: [...CONTENT_VISIBILITIES],
      defaultValue: 'private',
    },
    {
      // Which section of an invitation this block is. Drives the grouping in the
      // editor's library panel and the shop's facet, so it is indexed — every
      // library query filters or sorts on it. A closed enum rather than a `tags`
      // entry, for the reason spelled out in `roles.ts`.
      name: 'role',
      type: 'select',
      options: [...BLOCK_ROLES],
      defaultValue: 'other',
      index: true,
    },
    {
      // The designer's chosen shop image. Unlike a template, a block has no page
      // of its own to screenshot, so this is the whole shop window — and the
      // listing validator requires one before review.
      name: 'coverAsset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      // The machine-generated canvas snapshot, written by the save endpoint.
      // `media-thumbnails`, matching templates — these are derived images with a
      // different lifecycle from uploads and they do not count against storage.
      name: 'thumbnailAsset',
      type: 'upload',
      relationTo: 'media-thumbnails',
    },
    {
      name: 'content',
      type: 'json',
      defaultValue: EMPTY_BLOCK_FRAGMENT,
      jsonSchema: BlockFragmentSchema,
      // The fragment *is* the product once a block is priced. See
      // `content-access.ts` for why this is field-level and what it costs.
      access: { read: canReadBlockContent },
    },
    {
      name: 'meta',
      type: 'json',
      defaultValue: {},
    },
    makeListingField({ itemLabel: 'block' }),
    TagsField({ defaultValue: ['block'] }),
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      defaultValue: (props) => {
        const { user, req } = props
        return req.user?.id || user?.id
      },
    },
    {
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
    },
  ],
  endpoints: [
    {
      path: '/update-block/:id',
      method: 'patch',
      handler: BlocksUpdateByIdHandler,
    },
    {
      // The only writer for `visibility` — see `@/marketplace/visibility`.
      path: '/publish/:id',
      method: 'patch',
      handler: BlockPublishHandler,
    },
    {
      // The only writer of `listing.status` — see `listing.ts` for the rule.
      path: '/listing/:id',
      method: 'patch',
      handler: BlockListingHandler,
    },
    {
      // What the editor's block panel draws. Authenticated; resolves entitlement
      // per row so locked blocks can be shown without being usable.
      path: '/library',
      method: 'get',
      handler: BlocksLibraryHandler,
    },
    {
      // The enforcement point: the only way to obtain a block's fragment.
      path: '/use/:id',
      method: 'post',
      handler: BlockUseHandler,
    },
    {
      // The public shop window. Anonymous list form, deliberately — see the note
      // on the template equivalent.
      path: '/marketplace',
      method: 'get',
      handler: BlocksMarketplaceHandler,
    },
    {
      // Listing detail — metadata, price and designer, never the fragment.
      path: '/marketplace/:slug',
      method: 'get',
      handler: BlockMarketplaceDetailHandler,
    },
  ],
}
