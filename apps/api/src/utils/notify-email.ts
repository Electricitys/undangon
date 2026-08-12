import type { PayloadRequest } from 'payload'
import type { NotificationEvent } from '@/collections/Notifications/statuses'

/**
 * The email channel. **This deliberately does nothing, and it is built so that it
 * cannot be mistaken for something that does.**
 *
 * There is no mail transport in this repository: no adapter in
 * `payload.config.ts`, no `nodemailer`/`@payloadcms/email-*` dependency, no
 * credentials, no queue. The user-facing toggle in `/settings` records a real
 * preference and `notify()` really reads it before calling this — so shipping
 * delivery later is one function body and one config line, with no data migration
 * and no re-consent. What it does not do is send anything.
 *
 * Four things keep that honest, and each fails *loudly* rather than quietly if
 * someone tries to pretend otherwise:
 *
 * 1. The return type is the **literal** `{ sent: false }`. `sent` is not
 *    `boolean` — it is `false`. Any future `if (result.sent) { … }` is code
 *    TypeScript narrows to `never`, and nobody can return `sent: true` without
 *    changing this signature, which is the review that ought to happen.
 * 2. **The `notifications` collection has no email column at all** — no
 *    `emailSentAt`, no `emailStatus`, no `emailQueued`. There is no field in which
 *    a row could claim a delivery that never happened, so no report can ever add
 *    one up.
 * 3. It logs on **every** call, saying *not sent*. An operator working out why a
 *    customer got no mail finds the answer in the log rather than in this file.
 * 4. `docs/STATUS.md` lists the email half as not built, and the copy on
 *    `/settings` says so to the user's face — beside the switch, permanently
 *    visible, not in a tooltip.
 *
 * ## To make it real
 *
 * Add a Payload email adapter in `payload.config.ts`, replace this body, and *then*
 * add `emailStatus` + `emailSentAt` to `notifications` in their own migration —
 * introduced together with the code that sets them, so those columns never spend a
 * release meaning nothing. Two further things belong in that change, not here:
 * bounce handling, and a **separate** marketing-consent flag.
 * `users.notifications.emailEnabled` is a transactional/activity preference under
 * performance-of-contract; the privacy policy's "Product news and marketing email"
 * row is consent-based and withdrawable, and reusing this flag for both would turn
 * a service-notice preference into a claimed marketing consent.
 */
export const dispatchNotificationEmail = async (
  req: PayloadRequest,
  input: {
    event: NotificationEvent
    recipientId: number
    title: string
    body?: string
    url?: string
  },
): Promise<{ sent: false; reason: 'no-transport' }> => {
  // INFO, not WARN: nothing is wrong, the channel simply does not exist yet. It is
  // unconditional so that "did this deployment try to email me?" is answerable
  // from the log alone. No address is passed in or recorded — nothing needs one.
  req.payload.logger.info(
    `notification-email: NOT SENT — no mail transport is configured (utils/notify-email.ts). ` +
      `event=${input.event} recipient=${input.recipientId}`,
  )

  return { sent: false, reason: 'no-transport' }
}
