import type { PayloadHandler } from 'payload'
import { forbidden } from '@/utils/endpoint-responses'
import { clientKey, rateLimit, tooManyRequests } from '@/utils/rate-limit'
import { authNormalize } from '@/utils/user-normalize'

/**
 * `POST /notifications/read-all` — clear the caller's bell.
 *
 * The only custom endpoint this collection has, and the reason it is the only one
 * is worth stating: every *other* operation is expressible as a query the
 * collection's own access rules already police, so a handler for it would have
 * strictly less enforcement than the REST surface, not more. Listing is
 * `useList`, the unread count is a `pageSize: 1` list read for its `total`,
 * marking one read is a `PATCH` that `canUpdateNotification` scopes to the
 * recipient and `immutableAfterCreate` narrows to the single writable field.
 *
 * This one has to exist because it is a **bulk** write. Payload's REST bulk update
 * takes a client-supplied `where`, which is precisely the thing not to expose on a
 * collection whose rows belong to individuals — so the filter here is built from
 * the authenticated user and is **never read off the request**. A bulk update
 * whose `where` comes from the client is a different feature with a different
 * blast radius.
 *
 * `overrideAccess: true` is safe for exactly that reason, and only that reason:
 * authorization happened above, and the `where` cannot be influenced from
 * outside. Do not add a body parameter to this handler.
 */
export const NotificationsReadAllHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  // Not a security boundary — the write is already scoped to one user's own rows.
  // This is here so a stuck client cannot turn a button into a write loop against
  // every row it owns.
  const limited = rateLimit(`notif-read-all:${user.id}:${clientKey(req)}`, {
    limit: 20,
    windowMs: 60_000,
  })
  if (!limited.allowed) return tooManyRequests(limited.retryAfter)

  const result = await req.payload.update({
    collection: 'notifications',
    where: {
      and: [{ recipient: { equals: user.id } }, { status: { equals: 'unread' } }],
    },
    data: { status: 'read' },
    overrideAccess: true,
    req,
  })

  return Response.json({ updated: result.docs?.length ?? 0 })
}
