import type { CollectionConfig, Where } from 'payload'
import { adminOnly, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'

export const JOIN_REQUEST_STATUSES = [
  'pending',
  'approved',
  'declined',
  'withdrawn',
] as const

export type JoinRequestStatus = (typeof JOIN_REQUEST_STATUSES)[number]

/**
 * Derived uniqueness key — non-null only while pending, so one person cannot
 * queue five requests against the same team by refreshing the join link. The same
 * idiom as `teams.personalKey`, `subscriptions.activeKey` and
 * `licenses.licenseKey`: NULLs are distinct in Postgres, so any number of settled
 * requests may accumulate as history.
 */
export const joinRequestKey = (
  teamId: number | string,
  userId: number | string,
  status?: string | null,
): string | null => (status === 'pending' ? `team:${teamId}:user:${userId}` : null)

/**
 * Someone asking to join a team via its share link.
 *
 * A request rather than a join, because the link is a **capability that gets
 * pasted into WhatsApp** — anyone who ends up holding it could otherwise walk into
 * the space. The owner approving is the consent step that the existing add-by-email
 * flow does not have, and the reason the link can be shared freely.
 *
 * **A pending request holds no seat.** Seats are counted from `teams.members`, and
 * nothing here writes that array — approval does, and the approval goes through the
 * ordinary team update so `enforceSeatQuota` is the single thing that decides
 * whether there is room. A queue may therefore exceed the seat count; the owner
 * simply cannot approve past it.
 */
export const TeamJoinRequests: CollectionConfig = {
  slug: 'team-join-requests',
  // "Join Requests" — the group heading already says Spaces & teams.
  labels: { singular: 'Join Request', plural: 'Join Requests' },
  admin: {
    group: 'Spaces & teams',
    useAsTitle: 'requestKey',
    defaultColumns: ['team', 'user', 'status', 'createdAt'],
    description: 'Pending asks to join a team via its share link. Approved by the team owner.',
  },
  access: {
    // The owner needs to see their queue; a requester needs to see their own ask
    // so the UI can say "waiting for approval" instead of losing it silently.
    read: async ({ req }) => {
      const user = authNormalize(req.user)?.user
      if (!user) return false
      if (isAdmin(user.roles)) return true

      const owned = await req.payload.find({
        collection: 'teams',
        where: { owner: { equals: user.id } },
        limit: 200,
        depth: 0,
        overrideAccess: true,
        req,
      })

      const or: Where[] = [{ user: { equals: user.id } }]
      if (owned.docs.length) {
        or.push({ team: { in: owned.docs.map((team) => team.id) } })
      }
      return { or }
    },
    // Every write goes through an endpoint that knows the rules — joining checks
    // the code, deciding checks ownership. Nothing may PATCH a status directly.
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  hooks: {
    beforeChange: [
      ({ data }) => {
        const teamId = relId(data.team)
        const userId = relId(data.user)
        data.requestKey =
          teamId && userId ? joinRequestKey(teamId, userId, data.status) : null
        return data
      },
    ],
  },
  fields: [
    // Nullable for the same reason every other ledger reference is: Payload emits
    // `ON DELETE SET NULL`, so a required relationship would make the team
    // undeletable. See the note in `Orders/index.ts`.
    { name: 'team', type: 'relationship', relationTo: 'teams', index: true },
    { name: 'user', type: 'relationship', relationTo: 'users', index: true },
    {
      name: 'requestKey',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, hidden: true },
    },
    {
      name: 'status',
      type: 'select',
      options: [...JOIN_REQUEST_STATUSES],
      defaultValue: 'pending',
      required: true,
      index: true,
    },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
    { name: 'decidedAt', type: 'date', admin: { readOnly: true } },
  ],
}
