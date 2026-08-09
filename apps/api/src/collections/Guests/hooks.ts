import type {
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  PayloadRequest,
} from 'payload'
import type { Invitation } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { isAdmin, userCanManageContent } from '@/utils/content-access'
import { quotaError } from '@/utils/entitlements'
import { relId } from '@/utils/rel-id'
import { generateGuestCode } from './code'

/**
 * Loads the invitation a guest is being filed under, or throws the same error a
 * missing one produces — a caller must never learn the difference between "that
 * invitation is not yours" and "that invitation does not exist".
 */
const loadInvitation = async (
  req: PayloadRequest,
  invitationId: number,
): Promise<Invitation> => {
  const invitation = await req.payload
    .findByID({
      collection: 'invitations',
      id: invitationId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)

  if (!invitation) throw quotaError('That invitation could not be found.')
  return invitation as Invitation
}

/**
 * Pins a guest to its invitation's team, and refuses invitations the caller may
 * not write.
 *
 * `team` is **always derived, never accepted from the client.** It is a
 * denormalisation — the authoritative answer is the invitation's team — so
 * letting a request supply it would let someone file a guest into a space they
 * can read and thereby leak the row into that team's list. Deriving it means the
 * only way to place a guest is to be able to write the invitation.
 *
 * This is the guest equivalent of `attachTeamBeforeChange`, but it cannot reuse
 * it: that hook defaults a *missing* team to the user's personal space, which for
 * a guest would silently detach the row from its invitation's team the moment
 * anyone updated it.
 */
export const attachGuestTeam: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  const user = authNormalize(req.user)?.user

  const invitationId = relId(data.invitation) ?? relId(originalDoc?.invitation)

  if (!invitationId) {
    // Enforced here rather than with `required: true` on the field: a required
    // relationship makes its parent undeletable, because Payload emits
    // `ON DELETE SET NULL` and Postgres cannot null a NOT NULL column. See the
    // note on the field itself.
    throw quotaError('A guest must belong to an invitation.')
  }

  const invitation = await loadInvitation(req, invitationId)

  // Admins are exempt from the membership check (an operator fixing a customer's
  // list must not be blocked by that customer's team), but not from the
  // derivation — the row still has to land in the right space.
  if (user && !isAdmin(user.roles)) {
    const allowed = await userCanManageContent(req.payload, invitation, user, req)
    if (!allowed) throw quotaError('That invitation could not be found.')
  }

  data.invitation = invitationId
  data.team = relId(invitation.team) ?? null

  if (operation === 'create') data.rsvp = { status: 'pending', ...(data.rsvp ?? {}) }

  return data
}

/**
 * Assigns the guest's code on create, and never lets a client choose one.
 *
 * The code is a **capability**: whoever holds it can open that guest's
 * personalised page and answer on their behalf. A client-supplied value would let
 * someone mint a guessable one (`code=budi`), so the field is overwritten on
 * create and pinned to its stored value on update.
 *
 * The unique index is the real guarantee. The pre-check loop below only exists so
 * a collision is never *observed* as a failed create — at ~59 bits it would take
 * an implausible number of guests to happen once, and a wedding host should not
 * meet a 500 because of it.
 */
export const assignGuestCode: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  if (operation !== 'create') {
    data.code = originalDoc?.code ?? data.code
    return data
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateGuestCode()
    const clash = await req.payload.count({
      collection: 'guests',
      where: { code: { equals: candidate } },
      req,
    })

    if (clash.totalDocs === 0) {
      data.code = candidate
      return data
    }
  }

  // Five collisions in a row is not bad luck, it is a broken RNG. Better to fail
  // loudly than to hand out a code that might already be someone else's.
  throw quotaError('Could not allocate a guest code. Please try again.')
}

/**
 * Removes an invitation's guests **before** the invitation itself is deleted.
 *
 * `beforeDelete`, not `afterDelete`, and the distinction is load-bearing: Payload
 * emits `ON DELETE SET NULL` for every relationship, so by the time an
 * `afterDelete` hook ran the database would already have nulled `guests.invitation`
 * and the `where` below would match nothing — leaving every guest of the deleted
 * invitation stranded in the table, still carrying names and phone numbers, with
 * nothing left pointing at them.
 *
 * Registered on `invitations`, not here, because that is the collection whose
 * delete it hangs off. It lives in this file so the knowledge that guests exist
 * stays inside the guests module.
 */
export const deleteInvitationGuests: CollectionBeforeDeleteHook = async ({ req, id }) => {
  await req.payload.delete({
    collection: 'guests',
    where: { invitation: { equals: id } },
    overrideAccess: true,
    req,
  })
}
