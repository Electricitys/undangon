import type { CollectionBeforeChangeHook, Payload, PayloadRequest, Where } from 'payload'
import { relId } from './rel-id'
import { isAdmin } from './content-access'
import { authNormalize } from './user-normalize'
import {
  assertWithinLimit,
  bytesToMb,
  MB,
  quotaError,
  resolveTeamEntitlements,
} from './entitlements'

/**
 * Plan limits, enforced where the row is written.
 *
 * These run as `beforeChange` hooks rather than in the panel because the panel
 * is not the only writer: the editor save endpoints, the Payload admin UI, the
 * REST API and a future marketplace all create content. A check in the UI is a
 * hint; a check here is the rule.
 *
 * **Ordering matters.** Every hook below reads `data.team`, which
 * `attachTeamBeforeChange` is what resolves (defaulting to the creator's
 * personal team). Register these *after* it, or a create with no explicit team
 * measures the wrong space — or no space at all.
 *
 * Admins are exempt throughout: an operator fixing a customer's account must not
 * be blocked by that customer's plan.
 *
 * **Nothing is counted until it has to be.** Every hook resolves entitlements
 * first and returns early on an unlimited limit, because the plans with no limit
 * are exactly the plans with the most rows — so a naive "count, then compare"
 * makes the largest customers pay the most for a guaranteed no-op.
 *
 * A server-side caller can opt out with `context.skipQuotaEnforcement`, the same
 * escape hatch `allowPersonalTeamDelete` and `allowInvitationStateChange` use.
 * `context` cannot be set over HTTP, so this is not a bypass a client can reach;
 * its callers today are integration fixtures that need to stand up more content
 * than a free plan allows in order to test something else entirely. Note that it
 * is deliberately *not* keyed on `overrideAccess` — every custom endpoint in this
 * codebase runs with `overrideAccess: true` and authorizes imperatively, so tying
 * the quota to it would make it bypassable from any of them.
 */

const skipsQuota = (context: unknown): boolean =>
  Boolean((context as { skipQuotaEnforcement?: boolean } | undefined)?.skipQuotaEnforcement)

/** Cheap `SELECT COUNT(*)` — never hydrates the rows. */
const countForTeam = async (
  payload: Payload,
  collection: 'invitations' | 'templates' | 'blocks',
  teamId: number,
  req: PayloadRequest,
): Promise<number> => {
  const { totalDocs } = await payload.count({
    collection,
    where: { team: { equals: teamId } },
    req,
  })
  return totalDocs
}

const upgradeHint = 'Upgrade your plan from Billing to raise this limit.'

const makeCountQuotaHook = (
  collection: 'invitations' | 'templates' | 'blocks',
  key: 'maxInvitations' | 'maxTemplates' | 'maxBlocks',
  noun: string,
): CollectionBeforeChangeHook => {
  return async ({ data, req, operation, context }) => {
    // Only a create adds to the count. An update that happens to carry `team`
    // is a move, not growth, and blocking it would strand content.
    if (operation !== 'create' || skipsQuota(context)) return data

    const user = authNormalize(req.user)?.user
    if (!user || isAdmin(user.roles)) return data

    const teamId = relId(data.team)
    if (!teamId) return data

    const entitlements = await resolveTeamEntitlements(req.payload, teamId, req)
    const limit = entitlements[key]
    if (limit == null) return data // unlimited — do not pay for the count

    const current = await countForTeam(req.payload, collection, teamId, req)

    assertWithinLimit(
      limit,
      current,
      `Your ${entitlements.planName} plan allows ${limit} ${noun}. ${upgradeHint}`,
    )

    return data
  }
}

export const enforceInvitationQuota = makeCountQuotaHook(
  'invitations',
  'maxInvitations',
  'invitations',
)

export const enforceTemplateQuota = makeCountQuotaHook(
  'templates',
  'maxTemplates',
  'templates',
)

/**
 * Saved blocks per team.
 *
 * This one exists because of *who* may write the row rather than what it costs.
 * Templates are a designer's output and were always bounded in practice; blocks
 * are something **any** signed-in customer creates, every time they save a section
 * for reuse. An unbounded row-per-click on the free tier is an abuse surface, and
 * it is much easier to add the limit before the behaviour ships than to introduce
 * one under people who already have four hundred.
 */
export const enforceBlockQuota = makeCountQuotaHook('blocks', 'maxBlocks', 'saved blocks')

/**
 * Saved guests, counted **per invitation** rather than per team.
 *
 * Every other count quota above is per team, because storage and content counts
 * are properties of a space. A guest list is a property of an *event*: a studio
 * running three weddings back to back would otherwise find its second wedding
 * capped by its first, which is not a limit anybody would knowingly sell. So this
 * one deliberately does not go through `makeCountQuotaHook`.
 *
 * `0` is a real, distinct state here — the free tier has no saved guest list at
 * all — and it gets its own sentence. "Your Free plan allows 0 guests" reads as a
 * bug; the truth is that those customers have a different feature (type a name,
 * send, repeat, unlimited), and the message needs to say so or every free user
 * files a support ticket.
 */
export const enforceGuestQuota: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  context,
}) => {
  if (operation !== 'create' || skipsQuota(context)) return data

  const user = authNormalize(req.user)?.user
  if (!user || isAdmin(user.roles)) return data

  const teamId = relId(data.team)
  const invitationId = relId(data.invitation)
  if (!teamId || !invitationId) return data

  const entitlements = await resolveTeamEntitlements(req.payload, teamId, req)
  const limit = entitlements.maxGuests
  if (limit == null) return data // unlimited — do not pay for the count

  if (limit === 0) {
    throw quotaError(
      `Your ${entitlements.planName} plan does not include a saved guest list. ` +
        'You can still send personalised invitations one guest at a time from the ' +
        `composer, with no limit. ${upgradeHint}`,
    )
  }

  const { totalDocs } = await req.payload.count({
    collection: 'guests',
    where: { invitation: { equals: invitationId } },
    req,
  })

  assertWithinLimit(
    limit,
    totalDocs,
    `Your ${entitlements.planName} plan allows ${limit} guests per invitation. ${upgradeHint}`,
  )

  return data
}

/**
 * Storage, summed from `media.filesize` — which Payload already stores on every
 * upload, so this needs no bookkeeping column that could drift from reality.
 *
 * Platform-library rows are excluded: they carry no team, and they are the
 * platform's cost, not a customer's.
 *
 * ## This runs on replacement as well as upload, and it has to
 *
 * Payload lets an upload collection **swap its file on an update** — that is how
 * `media-thumbnails` rows are replaced in place by the editor save endpoints. So a
 * create-only gate was not a quota at all: a customer sitting just under their
 * allowance could `PATCH` a 3 MB file over a 5 KB one and land arbitrarily far
 * past it, with the meter on `/billing` then reporting the overage as fact. A
 * regression test in `quotas.int.spec.ts` covers the replacement path, and a
 * second one covers the case that must keep working — editing `alt` while already
 * at the cap.
 *
 * Two things make the update path different from the create path, and both matter:
 *
 * - **A metadata-only update must be free.** It stores nothing new, so it returns
 *   before doing any counting at all — no entitlement resolution, no query.
 * - **The row being replaced must not be counted against itself.** Swapping a
 *   500 KB file for a 400 KB one at the cap has to succeed, so the existing sum
 *   excludes this document and the new size replaces the old one rather than
 *   adding to it.
 */
export const enforceStorageQuota: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  originalDoc,
  context,
}) => {
  if (skipsQuota(context)) return data
  if (operation !== 'create' && operation !== 'update') return data

  const user = authNormalize(req.user)?.user
  if (!user || isAdmin(user.roles)) return data

  // `data.filesize` is already populated here — Payload runs `generateFileData`
  // before the collection's `beforeChange` hooks. Reading it rather than
  // `req.file.size` also covers the local API, where `payload.create({ file })`
  // never populates `req.file` and the incoming upload would count as zero.
  const incomingBytes = (data.filesize as number | undefined) ?? req.file?.size ?? 0
  const previousBytes = (originalDoc?.filesize as number | undefined) ?? 0

  // Nothing new is being stored: no file arrived, or the same one is being
  // re-saved alongside a metadata edit. Return before any counting — an `alt`
  // rename must not cost a query, let alone be refusable.
  if (operation === 'update' && (!incomingBytes || incomingBytes === previousBytes)) {
    return data
  }

  // On a partial update the client need not resend either field, so fall back to
  // the stored row for both.
  const teamId = relId(data.team) ?? relId(originalDoc?.team)
  const scope = data.scope ?? originalDoc?.scope
  if (!teamId || scope === 'platform') return data

  const entitlements = await resolveTeamEntitlements(req.payload, teamId, req)
  if (entitlements.storageMb == null) return data

  const where: Where[] = [
    { team: { equals: teamId } },
    { scope: { not_equals: 'platform' } },
  ]
  // Exclude the row being replaced, so its old bytes are not charged twice —
  // otherwise swapping a file for a smaller one could still be refused.
  if (operation === 'update' && originalDoc?.id) {
    where.push({ id: { not_equals: originalDoc.id } })
  }

  // Only `filesize` is read, so `select` keeps the upload `sizes` blob and the
  // per-doc URL wiring out of the result set.
  const existing = await req.payload.find({
    collection: 'media',
    where: { and: where },
    limit: 0,
    depth: 0,
    select: { filesize: true },
    overrideAccess: true,
    req,
  })

  const usedBytes = existing.docs.reduce((sum, doc) => sum + (doc.filesize ?? 0), 0)

  if (usedBytes + incomingBytes > entitlements.storageMb * MB) {
    throw quotaError(
      `Your ${entitlements.planName} plan includes ${entitlements.storageMb} MB of storage ` +
        `and you have used ${bytesToMb(usedBytes)} MB. ${upgradeHint}`,
    )
  }

  return data
}

/**
 * Seats, counted from `teams.members` — **half** of how seats are enforced.
 *
 * This hook stops a team *growing* past its allowance. It does not, and cannot,
 * do anything about a team that is already past it because the plan lapsed or
 * changed underneath it — the members are already in the array and nobody is
 * writing to it. That second case is handled on the read side by
 * `getWritableTeamIds`, which makes members beyond the seat count read-only after
 * a grace period. The two together are what make a seat limit mean something
 * after a downgrade; either alone leaves a hole.
 *
 * Nobody is ever removed from a team by either mechanism. Deleting someone's
 * collaborators because a card expired is not a behaviour worth shipping, and
 * keeping the membership row is what makes resubscribing instant.
 *
 * Personal spaces are exempt on both sides: a team of one by construction cannot
 * be over its allowance, and a seat limit there would be a limit on existing.
 *
 * `teams.members` is the only place membership is written, so this hook is the
 * single chokepoint rather than one guard among several — and it costs nothing
 * when the array did not grow.
 */
export const enforceSeatQuota: CollectionBeforeChangeHook = async ({
  data,
  req,
  operation,
  originalDoc,
  context,
}) => {
  if (skipsQuota(context)) return data
  if (data.isPersonal || originalDoc?.isPersonal) return data
  if (!Array.isArray(data.members)) return data

  const user = authNormalize(req.user)?.user
  if (!user || isAdmin(user.roles)) return data

  // `create` used to be exempt on the reasoning that the preceding hook seeds a
  // team with exactly one member. That is true of the hook, not of the request:
  // a client could POST a team with twenty members in the array and walk straight
  // past the limit, then have them all writing. A new team has no subscription
  // yet, so it is measured against the default plan — which is the honest answer,
  // because it does not have a paid one.
  const previous = Array.isArray(originalDoc?.members) ? originalDoc.members.length : 0
  if (operation !== 'create' && data.members.length <= previous) return data

  const entitlements = await resolveTeamEntitlements(req.payload, originalDoc?.id, req)

  // Note the comparison differs from the count quotas above, deliberately.
  // `assertWithinLimit` asks "is the *current* count below the limit" because the
  // row being created is not in the table yet; here the incoming `members` array
  // already includes the person being added, so the post-write total is what must
  // fit. Same rule, different vantage point — do not "fix" one into the other.
  if (data.members.length > entitlements.seats) {
    throw quotaError(
      `Your ${entitlements.planName} plan includes ${entitlements.seats} ` +
        `seat${entitlements.seats === 1 ? '' : 's'}. ${upgradeHint}`,
    )
  }

  return data
}
