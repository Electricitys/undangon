import type { PayloadHandler, Where } from 'payload'
import type { Block } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { getUserTeamIds } from '@/utils/content-access'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { forbidden } from '@/utils/endpoint-responses'
import { relId } from '@/utils/rel-id'
import { resolveBlockAccess } from '@/utils/block-access'
import { toMarketplaceListing } from '@/marketplace/projection'
import { LISTING_MODELS } from '@/marketplace/listing'
import { BLOCK_ROLES } from '../roles'

const MAX_LIMIT = 200

/** A library row: everything needed to paint a tile, and nothing to render one. */
export type BlockLibraryRow = ReturnType<typeof toMarketplaceListing> & {
  /** Own-team blocks are shown whatever their visibility; this says which. */
  visibility: string
  mine: boolean
  access:
    | { allowed: true; via: 'free' | 'plan' | 'purchase' }
    | { allowed: false; reason: 'needs_plan' | 'needs_purchase' }
}

/**
 * `GET /api/blocks/library` — what the editor's block panel draws.
 *
 * Returns **everything the caller could conceivably insert**: their own teams'
 * blocks at any visibility, plus every publicly listed block in the marketplace.
 * Locked rows are included on purpose — that is the "browse all, buy in canvas"
 * decision, and it is only safe because `content` is withheld by field access and
 * never appears in this projection at all. A designer's unsold work is advertised
 * here; their design is not.
 *
 * `access` is resolved per row rather than left to the client, because the client
 * cannot know about licences or plan entitlements without being told, and a client
 * that decides its own entitlement is not a gate. It costs at most two queries for
 * the whole page: `licensedBlockIds` and `resolveTeamEntitlements` are both
 * memoized on `req.context`, so a two-hundred-row library resolves them once.
 *
 * The limit is high (and the default is the whole page) because this feeds a
 * scroll-and-drag panel, not a paginated table — but it is still capped, since
 * this is a list endpoint any signed-in user can call.
 */
export const BlocksLibraryHandler: PayloadHandler = async (req) => {
  const { payload } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  const params = new URL(req.url ?? '', 'http://localhost').searchParams

  // The space the caller is working in decides which licences apply. Falls back
  // to their personal team, matching `attachTeamBeforeChange`.
  const teamIds = await getUserTeamIds(req, user.id)
  const requested = Number(params.get('teamId')) || undefined
  const activeTeamId =
    requested && teamIds.includes(requested)
      ? requested
      : (teamIds[0] ?? (await ensurePersonalTeam(payload, user.id, req)).id)

  const mineOnly = params.get('mine') === '1'

  const ownWhere: Where = { team: { in: teamIds.length ? teamIds : [-1] } }
  const shopWhere: Where = {
    and: [{ visibility: { equals: 'public' } }, { 'listing.status': { equals: 'listed' } }],
  }

  const and: Where[] = [mineOnly ? ownWhere : { or: [ownWhere, shopWhere] }]

  const role = params.get('role')
  if (role && (BLOCK_ROLES as readonly string[]).includes(role)) {
    and.push({ role: { equals: role } })
  }

  const model = params.get('model')
  if (model && (LISTING_MODELS as readonly string[]).includes(model)) {
    and.push({ 'listing.model': { equals: model } })
  }

  const search = params.get('search')?.trim()
  if (search) {
    and.push({ or: [{ title: { like: search } }, { description: { like: search } }] })
  }

  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(params.get('limit')) || 60))
  const page = Math.max(1, Number(params.get('page')) || 1)

  const found = await payload.find({
    collection: 'blocks',
    where: { and },
    sort: '-updatedAt',
    limit,
    page,
    // Populates `thumbnailAsset`, `coverAsset` and `team` — the projection reads
    // the image paths and the opted-in designer name and discards the rest.
    depth: 1,
    // The `where` above *is* the access rule, and it is stricter than
    // `canReadBlock` would be. Running with overrideAccess also keeps the
    // field-level `content` gate from being consulted 200 times for a field this
    // endpoint never returns.
    overrideAccess: true,
    req,
  })

  const docs: BlockLibraryRow[] = []
  for (const doc of found.docs as Block[]) {
    const access = await resolveBlockAccess(payload, doc, user, activeTeamId, req)
    docs.push({
      ...toMarketplaceListing('block', doc),
      visibility: doc.visibility ?? 'private',
      mine: teamIds.includes(relId(doc.team) as number),
      access: access.allowed
        ? { allowed: true, via: access.via }
        : { allowed: false, reason: access.reason },
    })
  }

  return Response.json({
    docs,
    totalDocs: found.totalDocs,
    totalPages: found.totalPages,
    page: found.page,
    limit: found.limit,
    hasNextPage: found.hasNextPage,
    teamId: activeTeamId,
  })
}
