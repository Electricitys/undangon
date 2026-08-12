import type {
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
} from 'payload'
import { quotaError } from '@/utils/entitlements'
import { relId } from '@/utils/rel-id'

/**
 * Every notification has a recipient.
 *
 * Enforced here rather than with `required: true` on the field, for the reason
 * documented on `attachWishTeam`: a required relationship makes its *parent*
 * undeletable, because Payload emits `ON DELETE SET NULL` and Postgres cannot null
 * a NOT NULL column. A required `recipient` would mean a user with one
 * notification could never be deleted — which would break account deletion, the
 * one operation the privacy policy actually promises.
 */
export const attachNotificationRecipient: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  if (operation !== 'create') return data

  const recipientId = relId(data.recipient) ?? relId(originalDoc?.recipient)
  if (!recipientId) throw quotaError('A notification must have a recipient.')

  data.recipient = recipientId
  return data
}

/**
 * Stamps `readAt` on the edge into `read`, and clears it on the way back out.
 *
 * Modelled on `stampWishModeration`. Two details are deliberate:
 *
 * - **On the transition only**, so re-marking an already-read notification does
 *   not move the timestamp. Same reasoning as `orders.paidAt`.
 * - **Assigned unconditionally**, which means a client-supplied `readAt` is
 *   overwritten whether or not the field-level rule stripped it first. The hook is
 *   the source of truth; the field rule is defence in depth, not the mechanism.
 */
export const stampNotificationRead: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  if (operation !== 'update') return data

  if (data.status === 'read' && originalDoc?.status !== 'read') {
    data.readAt = new Date().toISOString()
  }

  if (data.status === 'unread') data.readAt = null

  return data
}

/**
 * Removes a user's notifications **before** the user is deleted.
 *
 * Registered on `Users`, not here — the cascade hook always lives on the parent,
 * exactly as `deleteInvitationWishes` lives in `Wishes/hooks.ts` and is registered
 * on `Invitations`.
 *
 * `beforeDelete`, never `afterDelete`: Payload emits `ON DELETE SET NULL`, so by
 * the time an `afterDelete` ran the database would already have nulled
 * `notifications.recipient`, this `where` would match nothing, and every row would
 * be stranded. Stranded rows here are worse than merely untidy — `recipient equals
 * <id>` can never match null, so nothing in the product could ever read or delete
 * them again, and they hold the order numbers and amounts of a deleted account.
 */
export const deleteUserNotifications: CollectionBeforeDeleteHook = async ({
  req,
  id,
}) => {
  await req.payload.delete({
    collection: 'notifications',
    where: { recipient: { equals: id } },
    overrideAccess: true,
    req,
  })
}
