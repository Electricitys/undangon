import type { Payload, PayloadRequest } from 'payload'
import type { Block } from '@/payload-types'
import { relId } from './rel-id'
import { isAdmin } from './content-access'
import { resolveTeamEntitlements } from './entitlements'
import { isPriced, type ListingModel } from '@/marketplace/listing'

/** Why a team may use a block — and the value written to the usage ledger. */
export type BlockAccessVia = 'free' | 'plan' | 'purchase'

export type BlockAccess =
  | { allowed: true; via: BlockAccessVia; viaPackId?: number }
  | { allowed: false; reason: 'needs_plan' | 'needs_purchase'; model: ListingModel }

/**
 * Every block this team may use by virtue of a licence, as a set of block ids.
 *
 * **Two sources, one set.** A block can be licensed directly, or indirectly by a
 * licence on a pack that contains it. The pack side is resolved *live* — the
 * members are read now rather than fanned out into individual licences when the
 * pack was bought — which is what makes a designer adding a block to a pack give
 * it to everyone who already bought that pack.
 *
 * Memoized per request for the same reason `licensedTemplateIds` is, only more
 * so: the field-level gate on `blocks.content` runs once per row and the editor's
 * library panel renders the whole catalogue in one call. Two queries per request
 * beats two hundred, and it is the same cost whether the panel shows one block or
 * all of them.
 *
 * A licence with a past `expiresAt` is spent. Evaluated on read because there is
 * no scheduler to sweep it — the same lazy-expiry rule subscriptions use.
 */
export const licensedBlockSources = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<Map<number, number | null>> => {
  const cacheKey = `__block-licenses:${teamId}`
  const cached = req?.context?.[cacheKey] as Map<number, number | null> | undefined
  if (cached) return cached

  const found = await payload.find({
    collection: 'licenses',
    where: {
      and: [
        { team: { equals: teamId } },
        { status: { equals: 'active' } },
        { or: [{ block: { exists: true } }, { blockPack: { exists: true } }] },
      ],
    },
    limit: 0,
    depth: 0,
    select: { block: true, blockPack: true, expiresAt: true },
    overrideAccess: true,
    req,
  })

  const now = Date.now()
  // `null` means "licensed in its own right"; a number names the pack that
  // granted it. A direct licence always wins over a pack one — it is the more
  // specific fact, and the royalty basis differs between them.
  const sources = new Map<number, number | null>()
  const packIds: number[] = []

  for (const licence of found.docs) {
    // A licence with a past `expiresAt` is spent.
    if (licence.expiresAt && new Date(licence.expiresAt).getTime() < now) continue
    const blockId = relId(licence.block)
    if (blockId) sources.set(blockId, null)
    const packId = relId(licence.blockPack)
    if (packId) packIds.push(packId)
  }

  if (packIds.length) {
    const packs = await payload.find({
      collection: 'block-packs',
      where: { id: { in: packIds } },
      limit: 0,
      depth: 0,
      select: { blocks: true },
      overrideAccess: true,
      req,
    })
    for (const pack of packs.docs) {
      for (const member of pack.blocks ?? []) {
        const id = relId(member)
        if (id && !sources.has(id)) sources.set(id, pack.id)
      }
    }
  }

  if (req?.context) req.context[cacheKey] = sources
  return sources
}

/** The same answer as a plain set, for callers that only need membership. */
export const licensedBlockIds = async (
  payload: Payload,
  teamId: number,
  req?: PayloadRequest,
): Promise<Set<number>> =>
  new Set((await licensedBlockSources(payload, teamId, req)).keys())

/**
 * **The one entitlement question for blocks:** may this team use this block?
 *
 * Deliberately the same shape and the same ordering as `resolveTemplateAccess`,
 * down to the `via` it returns — that value is not decoration, it is what
 * `block-usages` records and therefore what a royalty split is later computed
 * from. Two resolvers that answer the same question differently is how a
 * marketplace grows a hole; if you change one, change both.
 *
 * Ownership and admin come first, so a designer is never locked out of their own
 * work and an operator can always reproduce a customer's problem.
 */
export const resolveBlockAccess = async (
  payload: Payload,
  block: Pick<Block, 'id' | 'team' | 'listing'>,
  user: { id: number; roles?: (string | null)[] | null },
  teamId: number,
  req?: PayloadRequest,
): Promise<BlockAccess> => {
  if (isAdmin(user.roles)) return { allowed: true, via: 'free' }

  // Your own team's block is yours, listed or not, priced or not.
  if (relId(block.team) === teamId) return { allowed: true, via: 'free' }

  const model = (block.listing?.model ?? 'free') as ListingModel

  // `free` is both the freebie tier and the default for a block with no listing
  // group at all — so a block saved privately and later shared reads as free
  // rather than as unpurchasable.
  if (model === 'free') return { allowed: true, via: 'free' }

  if (model === 'included') {
    const entitlements = await resolveTeamEntitlements(payload, teamId, req)
    return entitlements.marketplaceAccess
      ? { allowed: true, via: 'plan' }
      : { allowed: false, reason: 'needs_plan', model }
  }

  if (isPriced(model)) {
    const sources = await licensedBlockSources(payload, teamId, req)
    if (!sources.has(block.id)) {
      return { allowed: false, reason: 'needs_purchase', model }
    }
    const packId = sources.get(block.id)
    // `viaPackId` is not decoration either: a block reached through a bundle is
    // priced differently from the same block bought alone, and this is the only
    // moment that distinction is knowable.
    return packId
      ? { allowed: true, via: 'purchase', viaPackId: packId }
      : { allowed: true, via: 'purchase' }
  }

  // Unreachable while `LISTING_MODELS` has three members; fail closed if a fourth
  // is added without extending this function.
  return { allowed: false, reason: 'needs_purchase', model }
}
