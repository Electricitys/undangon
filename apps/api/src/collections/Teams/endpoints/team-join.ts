import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import type { Team } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { isAdmin } from '@/utils/content-access'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { notify } from '@/utils/notify'
import { generateJoinCode } from '../join-code'
import { SKIP_MEMBER_ADDED } from '../notifications'

/**
 * How to name a person in a notification body.
 *
 * `username` is `required` and `unique`, so it always resolves to something —
 * unlike `name`, which is optional and would leave "wants to join" with no subject.
 */
const displayName = (person: { name?: string | null; username?: string | null }): string =>
  person.name || person.username || 'Someone'

const codeParams = z.object({ code: z.string().min(4).max(64) })
const idParams = z.object({ id: z.string() })

/** What the owner's UI needs to render the link and the queue. */
const teamSummary = (team: Team) => ({
  id: team.id,
  name: team.name,
  joinCode: team.joinCode ?? null,
})

/**
 * Look up a team by its share code.
 *
 * Always 404 on a miss — never "that team is full" or "that code expired" — so a
 * stranger holding a stale code cannot use this endpoint to discover which teams
 * exist. Runs with `overrideAccess` because the whole point is that the caller is
 * *not* yet a member and so cannot read the row.
 */
const findByCode = async (
  req: Parameters<PayloadHandler>[0],
  code: string,
): Promise<Team | null> => {
  const found = await req.payload.find({
    collection: 'teams',
    where: { joinCode: { equals: code } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (found.docs[0] as Team | undefined) ?? null
}

/**
 * `GET /teams/join/:code` — what a link resolves to, before committing.
 *
 * Lets `/join/[code]` say *which* team is being joined rather than asking someone
 * to accept a blank invitation. Returns only the name: a link-holder is not yet a
 * member and has no business seeing the roster, the plan or the content.
 */
export const TeamJoinPreviewHandler: PayloadHandler = async (req) => {
  try {
    const { code } = codeParams.parse(req.routeParams)
    const team = await findByCode(req, code)
    if (!team || team.isPersonal) return notFound()

    const user = authNormalize(req.user)?.user
    const alreadyMember = Boolean(
      user && team.members?.some((m) => relId(m.member) === user.id),
    )

    let requested = false
    if (user && !alreadyMember) {
      const existing = await req.payload.find({
        collection: 'team-join-requests',
        where: { requestKey: { equals: `team:${team.id}:user:${user.id}` } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      requested = existing.docs.length > 0
    }

    return Response.json({ team: { id: team.id, name: team.name }, alreadyMember, requested })
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    throw err
  }
}

/**
 * `POST /teams/join/:code` — ask to join.
 *
 * Creates a **pending request**, never a membership: the link travels through
 * WhatsApp and could reach anyone, so the owner is the gate. Idempotent — asking
 * twice returns the request that already exists rather than erroring, because a
 * double tap on a phone should not read as a failure.
 */
export const TeamJoinHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const { code } = codeParams.parse(req.routeParams)
    const team = await findByCode(req, code)
    if (!team || team.isPersonal) return notFound()

    if (team.members?.some((m) => relId(m.member) === user.id)) {
      return badRequest('You are already in this team.')
    }

    const key = `team:${team.id}:user:${user.id}`
    const existing = await req.payload.find({
      collection: 'team-join-requests',
      where: { requestKey: { equals: key } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })

    if (existing.docs[0]) {
      return Response.json(
        { id: existing.docs[0].id, status: 'pending', alreadyRequested: true },
        { status: 200 },
      )
    }

    const request = await req.payload.create({
      collection: 'team-join-requests',
      data: { team: team.id, user: user.id, status: 'pending' },
      overrideAccess: true,
      req,
    })

    // Here rather than in a `team-join-requests` hook because the collection's
    // create is `adminOnly` and this handler is the only writer there is — and it
    // already holds the team and the owner, which a hook would have to re-fetch.
    //
    // Addressed to the owner specifically, not `{ teamId: ... }`: the owner is the
    // only person who can decide (`teams.owner` is the sole role with write power),
    // so telling the rest of the team would be telling them about something they
    // cannot act on.
    const ownerId = relId(team.owner)
    if (ownerId) {
      await notify(req, {
        event: 'join_request_received',
        to: { userIds: [ownerId] },
        title: `${displayName(user)} wants to join ${team.name}`,
        body: 'Approve or decline the request in the team settings.',
        url: `/teams/edit/${team.id}`,
        dedupe: `join-request:${request.id}:received`,
      })
    }

    return Response.json(
      { id: request.id, status: 'pending', alreadyRequested: false },
      { status: 201 },
    )
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    req.payload.logger.error({ err }, 'Failed to record a join request')
    return Response.json({ errors: [{ message: 'Something went wrong' }] }, { status: 500 })
  }
}

/**
 * `PATCH /teams/join-requests/:id` — the owner decides.
 *
 * Approving appends to `teams.members` through the ordinary update, so
 * `enforceSeatQuota` runs and is **the only thing that decides whether there is
 * room**. Approving into a full team therefore fails with the seat message rather
 * than a second copy of the rule written here.
 */
export const TeamJoinDecideHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const { id } = idParams.parse(req.routeParams)
    const body = z
      .object({ decision: z.enum(['approved', 'declined']) })
      .parse(await req.json?.())

    const request = await req.payload.findByID({
      collection: 'team-join-requests',
      id,
      depth: 0,
      overrideAccess: true,
      req,
    })

    if (request.status !== 'pending') {
      return badRequest(`That request is already ${request.status}.`)
    }

    const teamId = relId(request.team)
    const team = teamId
      ? ((await req.payload
          .findByID({ collection: 'teams', id: teamId, depth: 0, overrideAccess: true, req })
          .catch(() => null)) as Team | null)
      : null
    if (!team) return notFound()

    // Only the owner decides — `teams.owner` is the sole role with write power
    // (see `Teams.access.ts`); `members[].role` is not read anywhere.
    if (relId(team.owner) !== user.id && !isAdmin(user.roles)) return notFound()

    const requesterId = relId(request.user)
    if (!requesterId) return badRequest('That request has no user attached.')

    if (body.decision === 'approved') {
      const members = [...(team.members ?? [])]
      if (!members.some((m) => relId(m.member) === requesterId)) {
        members.push({ member: requesterId, role: ['member'] })
        // As the owner, not with `overrideAccess` — `enforceSeatQuota` reads the
        // acting user and exempts admins, so approving has to look like what it is.
        //
        // Suppressed around the write: `notifyOnMemberAdded` diffs the members
        // array and would otherwise tell this person twice, once with no
        // explanation. The `join_request_decided` notification below is the better
        // of the two because it knows *why* they were added. Set on `req.context`
        // directly rather than as an operation `context` so the flag is visible to
        // a hook running under this same `req`, and cleared in `finally` so a
        // throwing seat check cannot leave it set for the rest of the request.
        req.context[SKIP_MEMBER_ADDED] = true
        try {
          await req.payload.update({
            collection: 'teams',
            id: team.id,
            data: { members },
            user: req.user,
            overrideAccess: false,
            req,
          })
        } finally {
          delete req.context[SKIP_MEMBER_ADDED]
        }
      }
    }

    const decided = await req.payload.update({
      collection: 'team-join-requests',
      id: request.id,
      data: {
        status: body.decision,
        decidedBy: user.id,
        decidedAt: new Date().toISOString(),
      },
      overrideAccess: true,
      req,
    })

    // The gap this closes is named in `docs/business/monetization.md`: a join
    // request's outcome used to be visible only the next time the person opened the
    // app, so a decline was indistinguishable from being ignored.
    //
    // Sent for both outcomes. A decline links to `/teams` rather than to the team
    // itself, because the person cannot read that team and following the link would
    // land them on a 404.
    await notify(req, {
      event: 'join_request_decided',
      to: { userIds: [requesterId] },
      title:
        body.decision === 'approved'
          ? `You have joined ${team.name}`
          : `Your request to join ${team.name} was declined`,
      body:
        body.decision === 'approved'
          ? 'The space is now in your switcher.'
          : undefined,
      url: body.decision === 'approved' ? `/teams/edit/${team.id}` : '/teams',
      dedupe: `join-request:${request.id}:decided`,
      // An owner deciding on their own request — possible when an admin acts, or a
      // owner who somehow queued one — does not need telling what they just clicked.
      exclude: [user.id],
    })

    return Response.json({ id: decided.id, status: decided.status }, { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()

    // A seat rejection arrives as an `APIError` carrying its own status and a
    // user-facing message. Passing it through is the whole point of routing
    // approval via the ordinary update: the owner is told they are out of seats,
    // in the same words as anywhere else.
    const status = (err as { status?: number })?.status
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return Response.json(
        { message: (err as Error).message, errors: [{ message: (err as Error).message }] },
        { status },
      )
    }

    req.payload.logger.error({ err }, 'Failed to decide a join request')
    return Response.json({ errors: [{ message: 'Something went wrong' }] }, { status: 500 })
  }
}

/**
 * `POST /teams/:id/join-link/regenerate` — revoke a leaked link.
 *
 * There is no separate enable/disable flag: a new code makes every copy of the old
 * one a 404, which is the same outcome with one fewer state to reason about.
 */
export const TeamJoinLinkRegenerateHandler: PayloadHandler = async (req) => {
  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const { id } = idParams.parse(req.routeParams)
    const team = (await req.payload.findByID({
      collection: 'teams',
      id,
      depth: 0,
      overrideAccess: true,
      req,
    })) as Team

    if (relId(team.owner) !== user.id && !isAdmin(user.roles)) return notFound()
    if (team.isPersonal) return badRequest('A personal space has no join link.')

    const updated = (await req.payload.update({
      collection: 'teams',
      id: team.id,
      data: { joinCode: generateJoinCode() },
      overrideAccess: true,
      req,
    })) as Team

    return Response.json(teamSummary(updated), { status: 200 })
  } catch (err) {
    if (err instanceof ZodError) return notFound()
    if (err instanceof NotFound) return notFound()
    req.payload.logger.error({ err }, 'Failed to regenerate a join link')
    return Response.json({ errors: [{ message: 'Something went wrong' }] }, { status: 500 })
  }
}
