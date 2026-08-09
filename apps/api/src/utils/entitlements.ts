import { APIError, type Payload, type PayloadRequest } from 'payload'
import type { Plan, Subscription } from '@/payload-types'
import { FREE_FALLBACK, planEntitlements, type PlanEntitlements } from '@/collections/Plans/features'
import { findLiveSubscription } from '@/collections/Subscriptions/live'
import { seatGraceDeadline } from './team-seats'

/**
 * What a team may do, and where that answer came from.
 *
 * `source` is not decoration — it is what the billing page uses to say "you are
 * on the Free plan" versus "your subscription lapsed", and what makes a support
 * question answerable without reading the database.
 */
export type Entitlements = PlanEntitlements & {
  planSlug: string
  planName: string
  planId: number | null
  subscriptionId: number | null
  status: string | null
  currentPeriodEnd: string | null
  source: 'subscription' | 'default' | 'fallback'
}

const FALLBACK_ENTITLEMENTS: Entitlements = {
  ...FREE_FALLBACK,
  planSlug: 'free',
  planName: 'Free',
  planId: null,
  subscriptionId: null,
  status: null,
  currentPeriodEnd: null,
  source: 'fallback',
}

const isExpired = (subscription: Subscription): boolean => {
  if (!subscription.currentPeriodEnd) return false // perpetual
  return new Date(subscription.currentPeriodEnd).getTime() < Date.now()
}

const fromPlan = (
  plan: Plan,
  extra: Partial<Entitlements> & Pick<Entitlements, 'source'>,
): Entitlements => ({
  ...planEntitlements(plan.features),
  planSlug: plan.slug,
  planName: plan.name,
  planId: plan.id,
  subscriptionId: null,
  status: null,
  currentPeriodEnd: null,
  ...extra,
})

/**
 * The single answer to "what may this team do?".
 *
 * Resolution order — subscription, then the plan flagged `isDefault`, then a
 * hardcoded floor:
 *
 * 1. **A live subscription** (`active` / `trialing`, enforced by the unique
 *    `activeKey`, so there is at most one).
 * 2. **The default plan.** A team with no subscription is on the free tier, and
 *    that tier's limits belong in the database where an operator can tune them.
 * 3. **`FREE_FALLBACK`.** Only reached when the plans table has no default —
 *    a fresh install, or a test worker that seeds none. Without it the function
 *    would have to fail closed (locking everyone out of a working app) or fail
 *    open (handing everyone unlimited).
 *
 * **Expiry is lazy, by design.** There is no jobs or queue infrastructure in
 * this repo, so nothing would run a nightly sweep. A row whose
 * `currentPeriodEnd` has passed is treated as expired *here*, on read, and
 * best-effort flipped to `expired` so the admin list tells the truth too. That
 * makes correctness independent of a scheduler; adding one later changes
 * nothing for callers.
 */
export const resolveTeamEntitlements = async (
  payload: Payload,
  teamId: number | null | undefined,
  req?: PayloadRequest,
): Promise<Entitlements> => {
  if (!teamId) return FALLBACK_ENTITLEMENTS

  // Quota hooks, access functions and the billing endpoint can all fire inside
  // one request; resolving four times would mean twelve queries.
  const cacheKey = `__entitlements:${teamId}`
  const cached = req?.context?.[cacheKey] as Entitlements | undefined
  if (cached) return cached

  const resolved = await resolve(payload, teamId, req)
  if (req?.context) req.context[cacheKey] = resolved
  return resolved
}

const resolve = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<Entitlements> => {
  // `depth: 1` populates `plan`, which the entitlement is read from.
  const subscription = await findLiveSubscription(payload, teamId, req, { depth: 1 })

  if (subscription) {
    const plan = subscription.plan as Plan | number
    if (!isExpired(subscription) && typeof plan === 'object' && plan) {
      return fromPlan(plan, {
        // A per-team seat override beats the plan's own count — how an operator
        // sells "your plan, plus two extra seats" without cloning the plan.
        seats: subscription.seats ?? planEntitlements(plan.features).seats,
        subscriptionId: subscription.id,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd ?? null,
        source: 'subscription',
      })
    }

    if (isExpired(subscription)) {
      // Best effort: the entitlement answer below does not depend on either write
      // succeeding — one keeps the admin list honest, the other opens the seat
      // grace window.
      try {
        await payload.update({
          collection: 'subscriptions',
          id: subscription.id,
          data: { status: 'expired' },
          overrideAccess: true,
          req,
        })

        // Open the grace window on the same lazy branch that noticed the lapse,
        // because there is no scheduler to notice it anywhere else. The allowance
        // has to be *stored*: a moment from now this subscription is gone from the
        // resolution chain and the team resolves to the default plan's one seat,
        // so nothing else would remember how many people to keep working.
        const lapsedSeats =
          subscription.seats ??
          (typeof plan === 'object' && plan ? planEntitlements(plan.features).seats : 1)

        if (lapsedSeats > 1) {
          const team = await payload
            .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
            .catch(() => null)

          // Only open it once. Re-stamping on every read would make the window
          // roll forward forever and the deadline never arrive.
          if (team && !team.seatGraceUntil) {
            await payload.update({
              collection: 'teams',
              id: teamId,
              data: {
                seatGraceUntil: seatGraceDeadline(),
                seatGraceSeats: lapsedSeats,
              },
              overrideAccess: true,
              req,
            })
          }
        }
      } catch (err) {
        payload.logger.warn(
          { err, subscriptionId: subscription.id },
          'Could not mark a lapsed subscription expired',
        )
      }
    }
  }

  const fallbackPlan = await payload.find({
    collection: 'plans',
    where: { and: [{ isDefault: { equals: true } }, { isActive: { equals: true } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const plan = fallbackPlan.docs[0] as Plan | undefined
  if (plan) return fromPlan(plan, { source: 'default' })

  return FALLBACK_ENTITLEMENTS
}

export const MB = 1024 * 1024

/** What a team has actually consumed, in the same units the plan states limits in. */
export type TeamUsage = {
  invitations: number
  templates: number
  storageMb: number
  seats: number
}

/**
 * Counts a team's usage against every limited dimension.
 *
 * **One function so the meter and the gate can never disagree.** `/billing` draws
 * a bar and a `beforeChange` hook rejects a write; if those two counted
 * differently — one including platform assets, say, or rounding storage another
 * way — a user would be blocked at "48 of 50 MB". They were separate
 * implementations of the same four queries before this.
 *
 * Uses `payload.count` rather than `find({ limit: 0 }).totalDocs`: the latter
 * hydrates every matching document to produce one integer, and an invitation
 * carries the whole GrapesJS project in `data`, so counting a 40-invitation team
 * moved megabytes of JSON per create. Storage still needs rows (there is no sum
 * operation in the query layer), but `select` narrows them to the one column.
 */
export const teamUsage = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<TeamUsage> => {
  const [invitations, templates, media, team] = await Promise.all([
    payload.count({ collection: 'invitations', where: { team: { equals: teamId } }, req }),
    payload.count({ collection: 'templates', where: { team: { equals: teamId } }, req }),
    payload.find({
      collection: 'media',
      where: { and: [{ team: { equals: teamId } }, { scope: { not_equals: 'platform' } }] },
      limit: 0,
      depth: 0,
      select: { filesize: true },
      overrideAccess: true,
      req,
    }),
    payload
      .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
      .catch(() => null),
  ])

  const storageBytes = media.docs.reduce((sum, doc) => sum + (doc.filesize ?? 0), 0)

  return {
    invitations: invitations.totalDocs,
    templates: templates.totalDocs,
    storageMb: bytesToMb(storageBytes),
    seats: Array.isArray(team?.members) ? team.members.length : 1,
  }
}

/** One decimal place — enough to be honest, not enough to look like a promise. */
export const bytesToMb = (bytes: number): number => Math.round((bytes / MB) * 10) / 10

/**
 * The error a quota rejection must throw.
 *
 * **Not a plain `Error`.** Payload treats an unrecognized throw from a
 * `beforeChange` hook as an internal fault and replaces the message with a
 * generic `500 Something went wrong` — which is the wrong answer twice over:
 * hitting a plan limit is an ordinary, expected outcome, and the user needs to
 * be told *which* limit so the upgrade prompt makes sense. `APIError` carries
 * the status and the message through to the client.
 *
 * 403 rather than 402 Payment Required: the request is understood and refused,
 * and 402 has no established client handling here.
 */
export const quotaError = (message: string) =>
  new APIError(message, 403, undefined, true)

/** Throws when a limit would be exceeded. `null` means unlimited. */
export const assertWithinLimit = (
  limit: number | null,
  current: number,
  message: string,
): void => {
  if (limit == null) return
  if (current < limit) return
  throw quotaError(message)
}
