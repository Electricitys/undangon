import type { CollectionAfterChangeHook } from 'payload'
import type { Team } from '@/payload-types'
import { notify } from '@/utils/notify'
import { relId } from '@/utils/rel-id'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Set on `req.context` around the membership write that an approved join request
 * performs, so the approved person is told once — by
 * `join_request_decided`, which knows *why* they were added — instead of twice.
 *
 * Set and cleared explicitly by the caller rather than passed as an operation
 * `context`, because the flag must be visible to a hook running under the *same*
 * `req` and must not outlive that one update. `TeamJoinDecideHandler` is the only
 * caller; see `withMemberAddedSuppressed` there.
 */
export const SKIP_MEMBER_ADDED = 'skipMemberAddedNotification' as const

const memberIds = (team?: Pick<Team, 'members'> | null): number[] =>
  (team?.members ?? [])
    .map((entry) => relId(entry.member))
    .filter((id): id is number => typeof id === 'number')

/**
 * Tells someone they have been added to a team.
 *
 * This covers the **add-by-email** path, which — unlike the share link — has no
 * approval step and no consent moment at all: an owner types an address and that
 * person is simply in a space, with whatever the space can see. Being told is the
 * minimum.
 *
 * A `create` is skipped: the only member of a brand-new team is its owner, who
 * just made it.
 *
 * Diffing `previousDoc.members` is the whole mechanism, and it is why this is a
 * collection hook rather than a line in an endpoint — membership is written by the
 * ordinary team update from at least three places (the team editor, join approval,
 * `ensurePersonalTeam`), and a diff catches all of them without each having to
 * remember.
 */
export const notifyOnMemberAdded: CollectionAfterChangeHook<Team> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (operation !== 'update') return doc
  if (req.context?.[SKIP_MEMBER_ADDED]) return doc

  const before = new Set(memberIds(previousDoc))
  const added = memberIds(doc).filter((id) => !before.has(id))
  if (!added.length) return doc

  const actor = authNormalize(req.user)?.user?.id

  await notify(req, {
    event: 'team_member_added',
    to: { userIds: added },
    title: `You were added to ${doc.name}`,
    body: 'The space is now in your switcher.',
    url: `/teams/edit/${doc.id}`,
    // An owner adding themselves — which `beforeChange` does on create, and which
    // a hand-edited members array can do again — does not need telling.
    exclude: actor ? [actor] : undefined,
    // One per person per team. Re-adding somebody who was removed will not
    // re-notify; that is the right trade against a notification per save of the
    // team editor, which is the far commoner event.
    dedupe: `team:${doc.id}:member`,
  })

  return doc
}
