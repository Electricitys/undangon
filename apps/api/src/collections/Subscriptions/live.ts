import type { Payload, PayloadRequest } from 'payload'
import type { Subscription } from '@/payload-types'
import { subscriptionActiveKey } from './statuses'

/**
 * The team's one live subscription, or null.
 *
 * There is at most one by construction — `activeKey` is unique and non-null only
 * while the row is `active`/`trialing` — so this is a single indexed lookup rather
 * than a filtered scan, and the caller never has to reason about which of several
 * rows counts.
 *
 * Extracted because three callers now need it and each had written the query
 * inline: entitlement resolution, order provisioning, and the seat-purchase guard.
 * The key format lives in `subscriptionActiveKey`; going through it here is what
 * keeps a hand-written `team:${id}` literal from drifting out of step with the
 * `beforeChange` hook that derives the stored value.
 *
 * Runs with `overrideAccess` — every caller uses it to make an authorization or
 * entitlement decision, so it has to see the row regardless of who is asking.
 */
export const findLiveSubscription = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
  opts?: { depth?: number },
): Promise<Subscription | null> => {
  const found = await payload.find({
    collection: 'subscriptions',
    where: { activeKey: { equals: subscriptionActiveKey(teamId, 'active') } },
    limit: 1,
    depth: opts?.depth ?? 0,
    overrideAccess: true,
    req,
  })

  return (found.docs[0] as Subscription | undefined) ?? null
}
