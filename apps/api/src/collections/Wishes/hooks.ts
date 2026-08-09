import type {
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
} from 'payload'
import type { Invitation } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { quotaError } from '@/utils/entitlements'
import { relId } from '@/utils/rel-id'

/**
 * Pins a wish to its invitation's team.
 *
 * `team` is derived, never accepted from a client — the same rule as
 * `attachGuestTeam`, and here the client is *anonymous*, so "never accepted" is
 * not a nicety. Without it a submission could name any team and land in that
 * team's moderation queue.
 */
export const attachWishTeam: CollectionBeforeChangeHook = async ({
  data,
  req,
  originalDoc,
}) => {
  const invitationId = relId(data.invitation) ?? relId(originalDoc?.invitation)

  if (!invitationId) {
    // Enforced here rather than with `required: true` on the field: a required
    // relationship makes its parent undeletable, because Payload emits
    // `ON DELETE SET NULL` and Postgres cannot null a NOT NULL column.
    throw quotaError('A wish must belong to an invitation.')
  }

  const invitation = (await req.payload
    .findByID({
      collection: 'invitations',
      id: invitationId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)) as Invitation | null

  if (!invitation) throw quotaError('That invitation could not be found.')

  data.invitation = invitationId
  data.team = relId(invitation.team) ?? null

  return data
}

/**
 * Stamps who took a wish down, and when.
 *
 * Only on the host's own action: a wish auto-hidden by the link guard is hidden by
 * the system, and recording a user id there would answer "who hid this" with the
 * name of whoever happened to look at the page next.
 */
export const stampWishModeration: CollectionBeforeChangeHook = ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  if (operation !== 'update') return data

  const user = authNormalize(req.user)?.user
  const was = originalDoc?.status
  const now = data.status

  if (was !== 'hidden' && now === 'hidden') {
    data.hiddenAt = new Date().toISOString()
    if (user) data.hiddenBy = user.id
    // A host hiding something overrides whatever reason it carried before.
    if (!data.hiddenReason) data.hiddenReason = 'host'
  }

  if (was === 'hidden' && now === 'visible') {
    data.hiddenAt = null
    data.hiddenBy = null
    data.hiddenReason = null
  }

  return data
}

/**
 * Removes an invitation's wishes **before** the invitation itself is deleted.
 *
 * `beforeDelete`, not `afterDelete`, for the reason documented on
 * `deleteInvitationGuests`: Payload emits `ON DELETE SET NULL`, so by the time an
 * `afterDelete` ran the database would already have nulled `wishes.invitation`,
 * the `where` would match nothing, and every wish would be stranded — public text
 * written by third parties, with nothing left pointing at it.
 */
export const deleteInvitationWishes: CollectionBeforeDeleteHook = async ({
  req,
  id,
}) => {
  await req.payload.delete({
    collection: 'wishes',
    where: { invitation: { equals: id } },
    overrideAccess: true,
    req,
  })
}
