import { NotFound, type PayloadHandler, type PayloadRequest } from 'payload'
import z, { ZodError } from 'zod'
import type { Block } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { getWritableTeamIds } from '@/utils/content-access'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { forbidden, notFound } from '@/utils/endpoint-responses'
import { resolveBlockAccess } from '@/utils/block-access'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { isVisibilityPublished } from '@/marketplace/visibility'
import { EMPTY_BLOCK_FRAGMENT } from '../fragment-schema'

const paramsSchema = z.object({ id: z.string() })

const bodySchema = z.object({
  // Both optional: the ledger row is worth writing even when the caller cannot
  // name a host — see `hostFields`.
  hostType: z.enum(['invitation', 'template']).optional(),
  hostId: z.union([z.string(), z.number()]).optional(),
  teamId: z.union([z.string(), z.number()]).optional(),
})

/**
 * The `hostInvitation` / `hostTemplate` half of a usage row — **verified, and
 * omitted rather than trusted**.
 *
 * The host id arrives from the browser and lands in a foreign key. A stale one
 * (a document deleted in another tab, an editor open since before a reset, a
 * client bug) makes the insert violate the constraint, and because the whole
 * ledger write is best-effort the row is then **lost entirely** — the one record
 * a royalty is computed from, discarded because a decorative join was wrong.
 *
 * So the host is checked first, and scoped to the caller's team so one customer
 * cannot attribute their use to somebody else's document. If it does not resolve,
 * the row is still written with no host: `block` + `designerTeam` + `team` +
 * `via` is what the money is calculated from, and a usage with an unknown host is
 * worth incomparably more than no usage at all.
 */
const hostFields = async (
  req: PayloadRequest,
  hostType: 'invitation' | 'template' | undefined,
  hostId: string | number | undefined,
  teamId: number,
): Promise<{ hostInvitation?: number } | { hostTemplate?: number } | Record<string, never>> => {
  if (!hostType || hostId === undefined) return {}

  const id = Number(hostId)
  if (!Number.isFinite(id)) return {}

  const collection = hostType === 'invitation' ? 'invitations' : 'templates'
  const found = await req.payload
    .find({
      collection,
      where: { and: [{ id: { equals: id } }, { team: { equals: teamId } }] },
      limit: 1,
      depth: 0,
      // No `select`: the two collections have different field maps, so a shared
      // projection does not typecheck. `limit: 1, depth: 0` is cheap enough for
      // an existence check.
      overrideAccess: true,
      req,
    })
    .catch(() => null)

  if (!found?.docs.length) {
    req.payload.logger.warn(
      { hostType, hostId, teamId },
      'Block usage recorded without a host — the document does not exist in this team',
    )
    return {}
  }

  return hostType === 'invitation' ? { hostInvitation: id } : { hostTemplate: id }
}

/**
 * `POST /api/blocks/use/:id` — hands back a block's fragment, if the caller may
 * have it.
 *
 * **This endpoint is the reason a paid block is worth anything.** It is the exact
 * counterpart of `POST /invitations/from-template`: the fragment never travels to
 * the browser through a list read (field access withholds it) or through a public
 * by-slug route (there isn't one), so the only way to obtain a priced block's
 * design is to be allowed to.
 *
 * Three things happen here that could not happen on the client:
 *
 * 1. **The entitlement is resolved** before `content` is ever read, and the same
 *    call decides *why* access was granted.
 * 2. **The read runs with `overrideAccess`**, so the field-level gate does not
 *    have to be relaxed for the caller.
 * 3. **A usage row is appended**, recording which entitlement justified the use —
 *    the only moment that fact is knowable, and the basis of any royalty split.
 *
 * Called on *drag start*, not on drop: the panel already knows from
 * `/blocks/library` whether a row is locked, so an allowed drag calls this to
 * fetch what it is about to insert, and a locked one never begins. Re-checking
 * server-side anyway covers the tab that has been open since before a licence
 * lapsed.
 */
export const BlockUseHandler: PayloadHandler = async (req) => {
  const { payload, routeParams } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const params = paramsSchema.parse(routeParams)
    const body = bodySchema.parse(await req.json?.())

    // Resolve the target space. Writable, not merely a member: inserting a block
    // changes a document, so an unseated member must not get this far.
    let teamId: number
    if (body.teamId) {
      teamId = Number(body.teamId)
      const memberOf = await getWritableTeamIds(req, user.id)
      if (!memberOf.includes(teamId)) return forbidden()
    } else {
      teamId = (await ensurePersonalTeam(payload, user.id, req)).id
    }

    const block = (await payload.findByID({
      collection: 'blocks',
      id: Number(params.id),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Block

    // Reachability first, entitlement second. A private block belonging to
    // someone else must 404, not advertise itself as purchasable.
    const ownTeam = relId(block.team) === teamId
    if (!ownTeam && !isVisibilityPublished(block.visibility)) return notFound()

    const access = await resolveBlockAccess(payload, block, user, teamId, req)
    if (!access.allowed) {
      return Response.json(
        {
          message:
            access.reason === 'needs_plan'
              ? 'This block is included with a paid plan. Upgrade to use it.'
              : 'This block needs to be purchased before you can use it.',
          errors: [
            {
              // The detail rides inside `errors[0]`, not beside it: `@payloadcms/sdk`
              // throws on a non-2xx and keeps only `message` and `errors`, so a
              // payload at the top level would reach the browser as nothing at all.
              message:
                access.reason === 'needs_plan'
                  ? 'This block is included with a paid plan.'
                  : 'This block needs to be purchased first.',
              code: access.reason,
              blockId: block.id,
              model: access.model,
              priceCents: block.listing?.priceCents ?? 0,
              currency: block.listing?.currency ?? 'IDR',
            },
          ],
        },
        // 402: the request is well-formed and understood, and money is what is
        // missing. Distinguishable from the 403 an unauthenticated caller gets.
        { status: 402 },
      )
    }

    // Append-only ledger. Best effort — a failure here is logged and swallowed,
    // since losing a royalty row is a reporting gap while failing the request
    // would cost the customer their edit.
    try {
      const entitlements = await resolveTeamEntitlements(payload, teamId, req)
      await payload.create({
        collection: 'block-usages',
        data: {
          block: block.id,
          // Set only when a pack licence is what allowed this — see
          // `resolveBlockAccess`.
          ...(access.viaPackId ? { blockPack: access.viaPackId } : {}),
          designerTeam: relId(block.team),
          ...(await hostFields(req, body.hostType, body.hostId, teamId)),
          team: teamId,
          via: access.via,
          // Frozen: plans get renamed, and a royalty report months later needs
          // the name as it was when the use happened.
          planSlug: entitlements.planSlug,
        },
        overrideAccess: true,
        req,
      })
    } catch (err) {
      payload.logger.error(
        { err, blockId: block.id, teamId },
        'Failed to record block usage — royalty attribution for this use is lost',
      )
    }

    return Response.json(
      {
        id: block.id,
        title: block.title,
        role: block.role ?? 'other',
        via: access.via,
        content: block.content ?? EMPTY_BLOCK_FRAGMENT,
      },
      { status: 200 },
    )
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()

    payload.logger.error({ err }, 'Failed to hand out a block fragment')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
