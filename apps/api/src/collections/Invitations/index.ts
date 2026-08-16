import type { CollectionConfig } from 'payload'
import { canCreatePage, canDeletePage, canReadPage, canUpdatePage } from './access'
import { SlugField } from '@/fields/slug-field'
import { TagsField } from '@/fields/tags-field'
import { attachTeamBeforeChange } from '@/utils/attach-team-hook'
import {
  createPublicDocHandler,
  isInvitationPublished,
  resolveShareImage,
  resolveWatermark,
} from '@/utils/public-doc-handler'
import { InvitationUpdateByIdHandler } from './endpoints/invitation-update'
import { InvitationPublishHandler } from './endpoints/invitation-publish'
import { InvitationFromTemplateHandler } from './endpoints/invitation-from-template'
import { invitationStateBeforeChange } from './hooks'
import { enforceInvitationQuota } from '@/utils/quota-hooks'
import { deleteInvitationGuests } from '@/collections/Guests/hooks'
import { deleteInvitationWishes } from '@/collections/Wishes/hooks'
import {
  GuestPublicHandler,
  GuestRsvpHandler,
} from '@/collections/Guests/endpoints/guest-public'
import { GuestsBulkHandler } from '@/collections/Guests/endpoints/guests-bulk'
import {
  CheckinCodeHandler,
  CheckinScanHandler,
  CheckinSessionHandler,
} from '@/collections/Guests/endpoints/checkin'
import { GuestMessagesField } from '@/collections/Guests/messages'
import {
  WishCreateHandler,
  WishesListHandler,
} from '@/collections/Wishes/endpoints/wishes-public'
import { OwnerField } from '@/fields/owner-field'

export const Invitations: CollectionConfig = {
  slug: 'invitations',
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    // `_status` exists here and not on `templates`, because only this collection
    // enables `versions.drafts`.
    defaultColumns: ['title', 'slug', '_status', 'team', 'updatedAt'],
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
    // `beforeDelete`, not `afterDelete` — Payload emits `ON DELETE SET NULL`, so
    // by the time an afterDelete ran the guests would already be orphaned with
    // their invitation reference nulled and nothing left to find them by. See
    // `Guests/hooks.ts`.
    beforeDelete: [deleteInvitationGuests, deleteInvitationWishes],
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
      // The customer's chosen share image. An invitation is not sold, so unlike
      // a template or a block this is not a shop window — it is what WhatsApp
      // draws when the link is pasted, and what the panel shows instead of the
      // canvas snapshot. Falls back to `thumbnailAsset` when unset.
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
      name: 'data',
      type: 'json',
      defaultValue: {},
    },
    {
      name: 'meta',
      type: 'json',
      defaultValue: {},
    },
    GuestMessagesField,
    {
      // Stops new wishes without taking the existing wall down. A wedding page
      // stays up for years and a public write form on it is a standing invitation
      // to spam long after anybody is reading; this is the host's off switch.
      name: 'wishesClosed',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Stop accepting new wishes. Existing ones stay on the page.',
      },
    },
    {
      // The usher link for QR check-in. Null until the host mints one, and
      // rotating it is how a code shared in a group chat is revoked — the same
      // capability idiom as `teams.joinCode`. Unique so a scan can resolve the
      // event from the code alone.
      name: 'checkinCode',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        description: 'Generated by POST /invitations/:id/checkin-code. Rotate to revoke.',
      },
    },
    TagsField({ defaultValue: ['invitation'] }),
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
      // **Above `/public/:slug`.** Payload matches endpoints in declaration
      // order, so the more specific personalised route has to be declared first
      // or the generic one could swallow it.
      path: '/public/:slug/guest/:code',
      handler: GuestPublicHandler,
      method: 'get',
    },
    {
      path: '/public/:slug/wishes',
      handler: WishesListHandler,
      method: 'get',
    },
    {
      // The first anonymous write with **no capability behind it** — the address
      // is the invitation URL, which is meant to be shared. See
      // `Wishes/endpoints/wishes-public.ts` for the guards that replace the code.
      path: '/public/:slug/wishes',
      handler: WishCreateHandler,
      method: 'post',
    },
    {
      // The first anonymous *write* in this system. Reached with nothing but the
      // guest's code — see `Guests/endpoints/guest-public.ts` for why that is the
      // security boundary and what the rate limiter is and is not for.
      path: '/rsvp/:code',
      handler: GuestRsvpHandler,
      method: 'post',
    },
    {
      // Paste-a-list import. Exists so the plan limit is measured once for the
      // whole batch rather than per row, which is what stops a half-imported list.
      path: '/guests/bulk',
      handler: GuestsBulkHandler,
      method: 'post',
    },
    {
      path: '/checkin/:code',
      handler: CheckinSessionHandler,
      method: 'get',
    },
    {
      path: '/checkin/:code',
      handler: CheckinScanHandler,
      method: 'post',
    },
    {
      path: '/:id/checkin-code',
      handler: CheckinCodeHandler,
      method: 'post',
    },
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
      // `shareImageUrl` is derived too — the cover or the snapshot, flattened to
      // a path so the populated `Media` row (owner, team, tags) never reaches an
      // anonymous caller. It is what `/i/[slug]` puts in `og:image`.
      handler: createPublicDocHandler(
        'invitations',
        isInvitationPublished,
        ['contentValues'],
        async (doc, req) => ({
          ...(await resolveWatermark(doc, req)),
          ...resolveShareImage(doc),
        }),
      ),
    },
  ],
}
