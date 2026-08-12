import { APIError, type CollectionBeforeChangeHook } from 'payload'
import { planSpaceMismatch } from '@/collections/Plans/features'
import { relId } from '@/utils/rel-id'

/**
 * Refuses a grant that puts the wrong kind of plan on a space.
 *
 * The admin path around `orders`. `POST /orders/request` and
 * `provisionSubscription` both check this, but `create`/`update` here are
 * `adminOnly` and an operator comping a subscription touches neither — which is
 * the one route to a mismatched space this would otherwise leave open.
 *
 * ## Only a write that *moves* the subscription is judged
 *
 * Existing rows are grandfathered, and that is not a courtesy — it is what keeps
 * the platform up. `resolveTeamEntitlements` **writes to this collection during an
 * ordinary read**: lazy expiry updates a lapsed row to `status: 'expired'`, and
 * `provisionSeats` writes `seats`. If this hook threw on those, a legacy
 * mismatched row would stop being merely unchangeable and start returning 400 on
 * every page load for that team, triggered by a `GET`, from a code path whose
 * whole design is best-effort.
 *
 * So the comparison below is the rule: judge a create, or an update that changes
 * the team or the plan. Anything else passes untouched.
 */
export const assertPlanFitsSpace: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  originalDoc,
}) => {
  const teamId = relId(data.team)
  const planId = relId(data.plan)
  if (!teamId || !planId) return data

  if (
    operation === 'update' &&
    relId(originalDoc?.team) === teamId &&
    relId(originalDoc?.plan) === planId
  ) {
    return data
  }

  // A deleted plan or team must not make its subscription rows unwritable — the
  // ledger outlives what it points at, which is why `subscriptions.team` is not
  // `required` in the first place.
  const [space, plan] = await Promise.all([
    req.payload
      .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
      .catch(() => null),
    req.payload
      .findByID({ collection: 'plans', id: planId, depth: 0, overrideAccess: true, req })
      .catch(() => null),
  ])
  if (!space || !plan) return data

  const mismatch = planSpaceMismatch(plan, Boolean(space.isPersonal))
  // 400 rather than `quotaError`'s 403: this is a malformed grant, not a limit
  // someone has run into.
  if (mismatch) throw new APIError(mismatch, 400, undefined, true)

  return data
}
