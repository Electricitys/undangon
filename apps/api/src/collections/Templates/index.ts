import type { CollectionConfig } from 'payload'
import { canCreatePage, canDeletePage, canReadPage, canUpdatePage } from './access'
import { TemplatesUpdateByIdHandler } from '@/collections/Templates/endpoints/templates-update'
import { TemplateDataSchema } from './field-data-schema'
import { TEMPLATE_CATEGORIES } from './categories'
import { TEMPLATE_VISIBILITIES } from './visibility'
import { TemplatePublishHandler } from './endpoints/template-publish'
import { TagsField } from '@/fields/tags-field'
import { SlugField } from '@/fields/slug-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import { createPublicDocHandler, isTemplatePublished } from '@/utils/public-doc-handler'
import { enforceTemplateQuota } from '@/utils/quota-hooks'
import { ListingField } from './listing-fields'
import { canReadTemplateData } from './data-access'
import { TemplateListingHandler } from './endpoints/template-listing'
import { TemplatesMarketplaceHandler } from './endpoints/templates-marketplace'
import { TemplateMarketplaceDetailHandler } from './endpoints/template-marketplace-detail'
import { TemplateContentFieldsHandler } from './endpoints/template-content-fields'
import { OwnerField } from '@/fields/owner-field'
import { seedTemplateContentFields } from './seed-content-fields'

export const Templates: CollectionConfig = {
  slug: 'templates',
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'visibility', 'team', 'updatedAt'],
  },
  versions: {
    maxPerDoc: 10,
  },
  access: {
    update: canUpdatePage,
    delete: canDeletePage,
    create: canCreatePage,
    read: canReadPage,
  },
  hooks: {
    // Quota after team resolution — see the note in `utils/quota-hooks.ts`.
    // The preset seed runs last: no point assembling a project for a create the
    // quota is about to refuse.
    beforeChange: [attachTeamBeforeChange, enforceTemplateQuota, seedTemplateContentFields],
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
      // The single authority on whether a template is publicly reachable — the
      // public endpoint, the catalog and `contentRead` all read this column, and
      // `PATCH /templates/publish/:id` is the only thing that should write it.
      name: 'visibility',
      type: 'select',
      options: [...TEMPLATE_VISIBILITIES],
      defaultValue: 'private',
    },
    {
      // What kind of event this template is for. Drives the customer-facing
      // catalog (`/catalog`), so it is indexed — every catalog page filters on
      // it. A closed enum rather than a `tags` entry: tags are an unconstrained
      // JSONB array already overloaded with plumbing values ('template',
      // 'thumbnail-<id>'), so a category there could not be enforced or filtered
      // cheaply.
      name: 'category',
      type: 'select',
      options: [...TEMPLATE_CATEGORIES],
      defaultValue: 'other',
      index: true,
    },
    {
      name: 'coverAsset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'thumbnailAsset',
      type: 'upload',
      relationTo: 'media-thumbnails',
    },
    {
      name: 'assets',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      defaultValue: [],
    },
    {
      name: 'data',
      type: 'json',
      defaultValue: {},
      jsonSchema: TemplateDataSchema,
      // The project JSON *is* the product once a template is priced. See
      // `data-access.ts` for why this is field-level and what it costs.
      access: { read: canReadTemplateData },
    },
    {
      name: 'meta',
      type: 'json',
      defaultValue: {},
    },
    ListingField,
    TagsField({ defaultValue: ['template'] }),
    OwnerField(),
    {
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
    },
  ],
  endpoints: [
    {
      path: '/update-template/:id',
      handler: TemplatesUpdateByIdHandler,
      method: 'patch',
    },
    {
      // The only writer for `visibility` — see `visibility.ts` for the rule.
      path: '/publish/:id',
      handler: TemplatePublishHandler,
      method: 'patch',
    },
    {
      // Anonymous render data for a public/unlisted template.
      path: '/public/:slug',
      method: 'get',
      handler: createPublicDocHandler('templates', isTemplatePublished),
    },
    {
      // The only writer of `listing.status` — see `listing.ts` for the rule.
      path: '/listing/:id',
      method: 'patch',
      handler: TemplateListingHandler,
    },
    {
      // The public shop window. A deliberate anonymous *list* form: the rule
      // against one exists to stop invitations being enumerated, and a shop
      // nobody can browse is not a shop.
      path: '/marketplace',
      method: 'get',
      handler: TemplatesMarketplaceHandler,
    },
    {
      // Listing detail — metadata, price and designer, never the project JSON.
      path: '/marketplace/:slug',
      method: 'get',
      handler: TemplateMarketplaceDetailHandler,
    },
    {
      // Field declarations only — what the anonymous onboarding form renders.
      // Between the two above: more than the detail (fields), far less than the
      // render endpoint (never `data`).
      path: '/marketplace/:slug/content-fields',
      method: 'get',
      handler: TemplateContentFieldsHandler,
    },
  ],
}
