import type { CollectionConfig } from 'payload'
import { canCreatePage, canDeletePage, canReadPage, canUpdatePage } from './access'
import { SlugField } from '@/fields/slug-field'
import { TagsField } from '@/fields/tags-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import {
  createPublicDocHandler,
  isInvitationPublished,
  resolveWatermark,
} from '@/utils/public-doc-handler'
import { InvitationUpdateByIdHandler } from './endpoints/invitation-update'
import { InvitationPublishHandler } from './endpoints/invitation-publish'
import { InvitationFromTemplateHandler } from './endpoints/invitation-from-template'
import { invitationStateBeforeChange } from './hooks'
import { enforceInvitationQuota } from '@/utils/quota-hooks'

export const Invitations: CollectionConfig = {
  slug: 'invitations',
  admin: {
    useAsTitle: 'title',
  },
  versions: {
    maxPerDoc: 3,
    drafts: true,
  },
  access: {
    read: canReadPage,
    create: canCreatePage,
    update: canUpdatePage,
    delete: canDeletePage,
  },
  hooks: {
    // `enforceInvitationQuota` must come after `attachTeamBeforeChange`: the
    // quota is per team, and that hook is what resolves `data.team`.
    beforeChange: [invitationStateBeforeChange, attachTeamBeforeChange, enforceInvitationQuota],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    {
      // Already accepted by the update endpoint and returned by the public
      // handler, and the edit form has always had an input for it — but the
      // field did not exist, so it silently discarded whatever the user typed.
      name: 'description',
      type: 'text',
    },
    SlugField({ basedOn: 'title', unique: true, index: true }),
    {
      // Which template this invitation started from. The design is still
      // copy-on-use (`data` is snapshotted, not linked), so this is a
      // provenance back-reference, not a live dependency: it lets the content
      // form re-read the designer's field definitions, and is the join a
      // marketplace will need to attribute a template's usage.
      name: 'template',
      type: 'relationship',
      relationTo: 'templates',
      index: true,
    },
    {
      // The customer's answers to the designer's content fields, keyed by field
      // name. Authoritative: these are merged into the reserved `content` data
      // source at render/load time rather than written into `data`, so there is
      // exactly one copy of the truth and it stays queryable.
      name: 'contentValues',
      type: 'json',
      defaultValue: {},
    },
    {
      name: 'assets',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      defaultValue: [],
    },
    {
      name: 'thumbnailAsset',
      type: 'upload',
      relationTo: 'media-thumbnails',
    },
    {
      name: 'data',
      type: 'json',
      defaultValue: {},
    },
    {
      name: 'meta',
      type: 'json',
      defaultValue: {},
    },
    TagsField({ defaultValue: ['invitation'] }),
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
      path: '/update-invitation/:id',
      handler: InvitationUpdateByIdHandler,
      method: 'patch',
    },
    {
      // The only writer allowed to move `data.state` — see `hooks.ts`.
      path: '/publish/:id',
      handler: InvitationPublishHandler,
      method: 'patch',
    },
    {
      // Copy-on-use, server-side. The only path that reads a template's `data`
      // on a customer's behalf, and therefore the only place the marketplace
      // entitlement can be enforced.
      path: '/from-template',
      handler: InvitationFromTemplateHandler,
      method: 'post',
    },
    {
      // Anonymous render data for a published invitation. No list form, so it
      // cannot be used to enumerate other people's invitations.
      path: '/public/:slug',
      method: 'get',
      // `contentValues` is whitelisted because the published page renders the
      // customer's answers. Without it, production would render the designer's
      // placeholders while preview (which reads the full doc as the owner)
      // rendered the real values — the exact preview/production divergence the
      // shared renderer exists to prevent.
      // `watermark` is derived, not a column: it comes from the owning team's
      // plan. The preview route resolves the same flag through
      // `GET /teams/:id/entitlements`, because a badge that appears only in
      // production is the same preview/production divergence `contentValues`
      // once caused.
      handler: createPublicDocHandler(
        'invitations',
        isInvitationPublished,
        ['contentValues'],
        resolveWatermark,
      ),
    },
  ],
}
