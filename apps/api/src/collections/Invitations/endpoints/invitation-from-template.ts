import { NotFound, type PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'
import {
  coerceContentDefault,
  contentFieldDefaults,
  normalizeRepeaterValue,
  readContentFields,
} from '@repo/editor/content-fields'
import type { Invitation, Template } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { relId } from '@/utils/rel-id'
import { getWritableTeamIds } from '@/utils/content-access'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { badRequest, forbidden, notFound } from '@/utils/endpoint-responses'
import { resolveTemplateAccess } from '@/utils/template-access'
import { resolveTeamEntitlements } from '@/utils/entitlements'
import { isVisibilityPublished } from '@/collections/Templates/visibility'

const bodySchema = z.object({
  templateId: z.union([z.string(), z.number()]),
  title: z.string().min(1).max(200),
  teamId: z.union([z.string(), z.number()]).optional(),
  // Answers gathered before the invitation existed — the anonymous onboarding
  // form. Deliberately `unknown` at the schema level: what a value may be
  // depends on the field the *template* declares, so validation happens against
  // that declaration in `sanitizedContentValues`, never against the client's
  // claims.
  contentValues: z.record(z.string(), z.unknown()).optional(),
})

/**
 * The designer's defaults, overlaid with only those submitted answers that the
 * template actually declares — the same coercions the customer form and the
 * render path already apply.
 *
 * Undeclared keys are dropped by construction (the loop walks the declared
 * fields, not the body), repeater rows go through `normalizeRepeaterValue` (a
 * string row would render ghost rows), and scalars through
 * `coerceContentDefault` (a string `"25"` in a number field makes the Content
 * tab's Save silently do nothing). A value that cannot be coerced falls back to
 * the designer's default rather than being stored broken.
 */
const sanitizedContentValues = (
  projectData: Record<string, unknown>,
  submitted: Record<string, unknown> | undefined,
): Record<string, unknown> => {
  const merged = contentFieldDefaults(projectData)
  if (!submitted) return merged

  for (const field of readContentFields(projectData)) {
    const raw = submitted[field.name]
    if (raw === undefined || raw === null) continue

    if (field.control === 'repeater') {
      if (Array.isArray(raw)) merged[field.name] = normalizeRepeaterValue(field, raw)
      continue
    }

    const coerced = coerceContentDefault(field.control, raw)
    if (coerced !== undefined) merged[field.name] = coerced
  }

  return merged
}

/**
 * Starts an invitation from a template — **server-side**.
 *
 * This endpoint is the reason the marketplace can charge for anything. Copy-on-use
 * used to happen in the browser: the create page fetched the template list with
 * `data` included and assembled the new invitation itself. That is fine when every
 * template is free and fatal the moment one is not, because the entitlement check
 * and the copy would both have lived on the client. Moving the copy here means the
 * only way to obtain a template's design is to be allowed to.
 *
 * Three things happen that could not happen on the client:
 *
 * 1. **The entitlement is resolved** (`resolveTemplateAccess`) before `data` is
 *    ever read, and the same call decides *why* access was granted.
 * 2. **The copy runs with `overrideAccess`**, so the field-level gate on
 *    `templates.data` does not have to be relaxed for the caller.
 * 3. **A usage row is appended**, recording which entitlement justified the use —
 *    the only moment that fact is knowable, and the basis of any royalty split.
 *
 * Quotas still apply: the invitation is created as the user, so a free-plan
 * customer at their cap is refused here exactly as they would be anywhere else.
 * `context.skipQuotaEnforcement` is deliberately *not* set.
 */
export const InvitationFromTemplateHandler: PayloadHandler = async (req) => {
  const { payload } = req

  const user = authNormalize(req.user)?.user
  if (!user) return forbidden()

  try {
    const body = bodySchema.parse(await req.json?.())

    // Resolve the target space, defaulting to the personal one like
    // `attachTeamBeforeChange` does.
    let teamId: number
    if (body.teamId) {
      teamId = Number(body.teamId)
      // Writable, not merely a member — this creates content in the team.
      const memberOf = await getWritableTeamIds(req, user.id)
      if (!memberOf.includes(teamId)) return forbidden()
    } else {
      teamId = (await ensurePersonalTeam(payload, user.id, req)).id
    }

    const template = (await payload.findByID({
      collection: 'templates',
      id: Number(body.templateId),
      depth: 0,
      overrideAccess: true,
      req,
    })) as Template

    // Reachability first, entitlement second. A private template belonging to
    // someone else must 404, not advertise itself as purchasable.
    const ownTeam = relId(template.team) === teamId
    if (!ownTeam && !isVisibilityPublished(template.visibility)) return notFound()

    const access = await resolveTemplateAccess(payload, template, user, teamId, req)
    if (!access.allowed) {
      return Response.json(
        {
          message:
            access.reason === 'needs_plan'
              ? 'This template is included with a paid plan. Upgrade to use it.'
              : 'This template needs to be purchased before you can use it.',
          errors: [
            {
              message:
                access.reason === 'needs_plan'
                  ? 'This template is included with a paid plan.'
                  : 'This template needs to be purchased first.',
              code: access.reason,
              templateId: template.id,
              model: access.model,
              priceCents: template.listing?.priceCents ?? 0,
              currency: template.listing?.currency ?? 'IDR',
            },
          ],
        },
        // 402: the request is well-formed and understood, and money is what is
        // missing. Distinguishable from the 403 an unauthenticated caller gets.
        { status: 402 },
      )
    }

    const projectData = (template.data ?? {}) as Record<string, unknown>

    const invitation = (await payload.create({
      collection: 'invitations',
      data: {
        title: body.title,
        // Copy-on-use: a snapshot, not a link, so later template edits never
        // disturb a live invitation. `state` is forced to draft because a published
        // template's project carries `state: 'production'` — the
        // `invitationStateBeforeChange` hook is the authority, this is defence in
        // depth and documentation.
        data: { ...projectData, state: 'draft' },
        // Provenance, and the join the usage ledger is reconciled against.
        template: template.id,
        // Seed the content form with the designer's placeholders — overlaid, when
        // the onboarding form supplied answers, with only what the template
        // declares — so the page never renders blank before the customer reaches it.
        contentValues: sanitizedContentValues(projectData, body.contentValues),
        team: teamId,
      },
      // As the user: quota hooks and team validation must both apply.
      user: req.user,
      overrideAccess: false,
      req,
    })) as Invitation

    // Append-only ledger. Best effort *after* the invitation exists — losing a
    // royalty row is a reporting gap, while failing the request would cost the
    // customer the thing they just made.
    try {
      const entitlements = await resolveTeamEntitlements(payload, teamId, req)
      await payload.create({
        collection: 'template-usages',
        data: {
          template: template.id,
          designerTeam: relId(template.team),
          invitation: invitation.id,
          team: teamId,
          via: access.via,
          // Frozen: plans get renamed, and a royalty report months later needs the
          // name as it was when the use happened.
          planSlug: entitlements.planSlug,
        },
        overrideAccess: true,
        req,
      })
    } catch (err) {
      payload.logger.error(
        { err, templateId: template.id, invitationId: invitation.id },
        'Failed to record template usage — royalty attribution for this use is lost',
      )
    }

    return Response.json(
      { id: invitation.id, slug: invitation.slug, title: invitation.title, via: access.via },
      { status: 201 },
    )
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { message: 'Bad request: Validation Error', errors: err.issues },
        { status: 400 },
      )
    }
    if (err instanceof NotFound) return notFound()

    // A quota rejection arrives here as an `APIError` with its own status and a
    // user-facing message; pass both through rather than flattening to a 500.
    const status = (err as { status?: number })?.status
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return Response.json(
        {
          message: (err as Error).message,
          errors: [{ message: (err as Error).message }],
        },
        { status },
      )
    }

    payload.logger.error({ err }, 'Failed to create an invitation from a template')
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [{ message: err instanceof Error ? err.message : 'Unknown error' }],
      },
      { status: 500 },
    )
  }
}
