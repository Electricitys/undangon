import type { Access, FieldAccess, Where } from 'payload'
import { isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * A notification belongs to exactly one person, and **that includes operators.**
 *
 * Every other read rule in this repo short-circuits `isAdmin(...) → true`
 * (`contentRead`, `teamScopedRead`, `canReadWish`, the join-request rule). This
 * one deliberately does not, and the departure is the point rather than an
 * oversight: a notification body quotes an order number and an amount today, and
 * a guest's name and the text of a wish once the deferred triggers land. There is
 * no operator task that needs to read somebody else's bell — an admin who needs
 * to know an order arrived gets their *own* notification — and "admins can see
 * everything" is exactly how a support convenience becomes a standing privacy
 * hole.
 *
 * `notifications.int.spec.ts` asserts that an admin gets **zero** rows for
 * someone else's notification, so this cannot be quietly re-aligned with the
 * other rules later as a consistency fix. If an operator ever genuinely needs to
 * inspect a delivery, that is a deliberate new endpoint with its own audit trail,
 * not a `true` added here.
 *
 * Note there is no legacy no-team fallback either, unlike `contentRead`: every
 * row in this collection was created after teams existed, and `recipient` is
 * always set (`attachNotificationRecipient` enforces it).
 */
export const canReadNotification: Access = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false

  return { recipient: { equals: user.id } } satisfies Where
}

/**
 * Marking your own as read. The same clause — the field rules below are what stop
 * this from also being "rewrite your own alerts".
 */
export const canUpdateNotification: Access = canReadNotification

/**
 * Dismissing your own. Deleting a notification destroys nothing but a message
 * already delivered, so unlike the content collections this is the recipient's to
 * do — and unlike `read`, there is no bulk door: `POST /notifications/read-all`
 * marks read, it never deletes.
 *
 * A future retention sweep (`RISKS#notification-retention`) will run with
 * `overrideAccess` from the server, not through this rule.
 */
export const canDeleteNotification: Access = canReadNotification

/**
 * Nothing may `POST /notifications`.
 *
 * Every row comes from `utils/notify.ts` running with `overrideAccess`, which is
 * the only thing that knows how to resolve recipients, dedupe, and consult the
 * email preference. A collection-level create would be a second door with none of
 * that on it — and, worse than the wishes case, a door through which one user
 * could plant a message in another user's bell. Same line `Wishes` and
 * `TeamJoinRequests` take.
 */
export const canCreateNotification: Access = ({ req }) =>
  isAdmin(authNormalize(req.user)?.user?.roles)

/**
 * **A recipient may mark a notification read. A recipient may never rewrite one.**
 *
 * Directly modelled on `immutableAfterCreate` in `Wishes/access.ts`, and load-bearing
 * for the same structural reason: `access.update` has to let the recipient write
 * *something* (`status`), and a collection-level rule cannot see which field is
 * being written. Without this, "mark as read" is also "edit the text of the alert
 * about your own overdue order" — and since a notification is the record of what
 * a person was told, that is a forgery tool, not a preference.
 *
 * Applied to every field except `status`. Create is left open because the create
 * path is already `canCreateNotification` above and runs with `overrideAccess`
 * from `notify()` — denying it here would block the only writer there is.
 */
export const immutableAfterCreate: FieldAccess = () => false
