import type { CollectionConfig } from 'payload'
import { canCreateTeam, canManageTeam, canReadTeam } from './Teams.access'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { personalTeamKey } from '@/utils/ensure-personal-team'
import { TeamsMineHandler } from './endpoints/teams-mine'
import { enforceSeatQuota } from '@/utils/quota-hooks'
import { TeamEntitlementsHandler } from './endpoints/team-entitlements'

export const Teams: CollectionConfig = {
  slug: 'teams',
  admin: {
    useAsTitle: 'name',
  },
  access: {
    read: canReadTeam,
    create: canCreateTeam,
    update: canManageTeam,
    delete: canManageTeam,
  },
  hooks: {
    // Guarantee the creator is recorded as owner and included as an owner member,
    // so read/manage access works regardless of what the client sends, and derive
    // `personalKey` so the DB can enforce one personal team per user.
    beforeChange: [
      ({ data, req, operation }) => {
        if (operation === 'create') {
          const uid = authNormalize(req.user)?.user?.id
          if (uid && !data.owner) data.owner = uid
          const ownerId = relId(data.owner) ?? uid
          const members = Array.isArray(data.members) ? data.members : []
          // Compare normalized ids — a relationship may arrive as an id or a document.
          if (ownerId && !members.some((m: { member?: unknown }) => relId(m.member) === ownerId)) {
            members.push({ member: ownerId, role: ['owner'] })
          }
          data.members = members
        }

        // Derived, never client-supplied. Null for normal teams (Postgres treats
        // NULLs as distinct, so a user can still own many of those).
        const ownerId = relId(data.owner)
        data.personalKey = data.isPersonal && ownerId ? personalTeamKey(ownerId) : null

        return data
      },
      // Seats, after the hook above has normalized `members`.
      enforceSeatQuota,
    ],
    // A user's canonical personal team is their private space and cannot be
    // deleted. Duplicates created by the old race ARE deletable, so they can be
    // cleaned up from /teams.
    beforeDelete: [
      async ({ req, id }) => {
        // Server-side escape hatch for seeds/admin scripts/tests. `context` is not
        // settable over HTTP, so this cannot be triggered by a client.
        if (req.context?.allowPersonalTeamDelete) return

        const team = await req.payload.findByID({
          collection: 'teams',
          id,
          depth: 0,
          overrideAccess: true,
          req,
        })
        if (!team?.isPersonal) return

        const ownerId = relId(team.owner)
        if (!ownerId) return

        const canonical = await req.payload.find({
          collection: 'teams',
          where: {
            and: [{ isPersonal: { equals: true } }, { owner: { equals: ownerId } }],
          },
          sort: 'id', // oldest is canonical — must match ensurePersonalTeam
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })

        if (canonical.docs[0]?.id === team.id) {
          throw new Error('Your personal team cannot be deleted.')
        }
      },
    ],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
    },
    {
      name: 'isPersonal',
      type: 'checkbox',
      defaultValue: false,
      admin: { readOnly: true },
    },
    {
      // Derived in beforeChange as `personal:<ownerId>` for personal teams, null
      // otherwise. The unique index is what physically prevents a second personal
      // team per user — the app-level find-or-create can always be raced.
      name: 'personalKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
    {
      /**
       * Who a marketplace listing is *by*.
       *
       * Attached to the team rather than the user because templates belong to
       * teams — attribution has to follow ownership, or a studio's listings would
       * be credited to whichever member happened to click save. A personal team
       * is a team of one, so a solo designer gets this for free.
       *
       * Only `displayName` is surfaced publicly today; the rest is groundwork for
       * a designer profile page, and none of it is exposed unless
       * `isPublicDesigner` is set.
       */
      name: 'publicProfile',
      type: 'group',
      admin: { description: 'Shown on marketplace listings by this space.' },
      fields: [
        {
          name: 'isPublicDesigner',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            description:
              'Attribute listings to this space publicly. Off means listings show as platform templates.',
          },
        },
        {
          name: 'displayName',
          type: 'text',
          admin: { description: "Falls back to the space name when empty." },
        },
        { name: 'bio', type: 'textarea' },
        { name: 'avatarAsset', type: 'upload', relationTo: 'media' },
      ],
    },
    {
      name: 'members',
      type: 'array',
      fields: [
        {
          name: 'role',
          type: 'select',
          hasMany: true,
          defaultValue: 'member',
          options: [
            {
              label: 'Owner',
              value: 'owner',
            },
            {
              label: 'Member',
              value: 'member',
            },
          ],
        },
        {
          name: 'member',
          type: 'relationship',
          relationTo: 'users',
        },
      ],
    },
  ],
  endpoints: [
    {
      path: '/mine',
      method: 'get',
      handler: TeamsMineHandler,
    },
    {
      // Plan + live usage for the billing page, in one round trip.
      path: '/:id/entitlements',
      method: 'get',
      handler: TeamEntitlementsHandler,
    },
  ],
}
