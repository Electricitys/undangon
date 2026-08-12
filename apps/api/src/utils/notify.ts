import type { PayloadRequest } from 'payload'
import type { Team, User } from '@/payload-types'
import type { NotificationEvent } from '@/collections/Notifications/statuses'
import { ADMIN_ROLES } from './content-access'
import { dispatchNotificationEmail } from './notify-email'
import { relId } from './rel-id'

/**
 * Who to tell.
 *
 * Three shapes rather than a bare id list, because *resolving* the recipients is
 * the part that goes wrong: "everyone on the team" and "every operator" are
 * queries with rules attached, and a call site that hand-rolled either would drift
 * from the rules the moment seats or roles changed.
 */
export type NotifyTarget =
  | { userIds: number[] }
  /** Every member of the team — seated or not. See `resolveRecipients`. */
  | { teamId: number }
  /** Every platform operator. */
  | { admins: true }

export type NotifyInput = {
  event: NotificationEvent
  to: NotifyTarget
  title: string
  body?: string
  /** Panel-relative deep link, e.g. `/admin/orders`. */
  url?: string
  /** Recipients to drop — the actor, usually, who does not need telling. */
  exclude?: number[]
  /**
   * Stable identity of the underlying event, for events that must fire at most
   * once (`order:42:paid`). Combined with the recipient id to form `dedupeKey`.
   * Omit for events that may legitimately repeat.
   */
  dedupe?: string
}

/**
 * Has this exact notification already been written?
 *
 * A **read**, deliberately, rather than letting the unique index on `dedupeKey`
 * reject the insert. Inside a transaction a rejected INSERT aborts the *whole*
 * transaction, so relying on the index would mean a re-fired hook took the order
 * update down with it — a `try/catch` around the insert cannot undo that (see the
 * note on `notify` below). A read cannot abort anything.
 *
 * The index stays as the backstop for the race this check cannot see: two requests
 * both reading "not there" before either inserts. That is rare, and the loser
 * fails safe — the triggering write is retried, and the second attempt finds the
 * row.
 */
const alreadySent = async (
  req: PayloadRequest,
  dedupeKey: string,
): Promise<boolean> => {
  const found = await req.payload.find({
    collection: 'notifications',
    where: { dedupeKey: { equals: dedupeKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    // No `req`, matching the insert: this has to read the same committed state the
    // insert will write into, not the caller's uncommitted view.
  })
  return found.docs.length > 0
}

const resolveRecipients = async (
  req: PayloadRequest,
  to: NotifyTarget,
): Promise<number[]> => {
  if ('userIds' in to) return to.userIds

  if ('teamId' in to) {
    const team = (await req.payload
      .findByID({
        collection: 'teams',
        id: to.teamId,
        depth: 0,
        overrideAccess: true,
        req,
      })
      .catch(() => null)) as Team | null

    // **All members, not the seated subset.** `getWritableTeamIds` documents the
    // principle this follows: read access is deliberately untouched by seats,
    // because taking away sight of work you contributed to punishes you for your
    // team owner's lapsed payment. A notification is a read.
    return (team?.members ?? [])
      .map((entry) => relId(entry.member))
      .filter((id): id is number => typeof id === 'number')
  }

  const admins = await req.payload.find({
    collection: 'users',
    where: {
      and: [
        { roles: { in: [...ADMIN_ROLES] } },
        { isDeleted: { not_equals: true } },
      ],
    },
    limit: 100,
    depth: 0,
    overrideAccess: true,
    req,
  })

  return admins.docs.map((doc) => doc.id)
}

/**
 * Consults the recipient's email preference, and then does not send an email.
 *
 * The preference is *genuinely* read — that is what makes `notify-email.ts` a seam
 * rather than dead code, and it is why enabling the toggle changes the log output.
 * A miss here is silent on purpose: a deleted user or a failed lookup should not
 * cost the in-app notification that was already written.
 */
const maybeEmail = async (
  req: PayloadRequest,
  recipientId: number,
  input: NotifyInput,
): Promise<void> => {
  const recipient = (await req.payload
    .findByID({
      collection: 'users',
      id: recipientId,
      depth: 0,
      overrideAccess: true,
      req,
    })
    .catch(() => null)) as User | null

  if (!recipient?.notifications?.emailEnabled) return

  await dispatchNotificationEmail(req, {
    event: input.event,
    recipientId,
    title: input.title,
    body: input.body,
    url: input.url,
  })
}

/**
 * Create in-app notifications for an event.
 *
 * The single door into the `notifications` collection — collection-level `create`
 * is `adminOnly` precisely so that this is the only writer, and it is therefore
 * the only place that knows how to resolve recipients, dedupe, and consult the
 * email preference.
 *
 * ## It never throws, and it never runs in the caller's transaction
 *
 * Both halves are load-bearing, neither is the obvious choice, and the second one
 * constrains the schema — so it is worth reading before adding a field to
 * `notifications`.
 *
 * The house pattern for "do something after an event" is an inline hook wrapped in
 * try/catch so a failure cannot break the primary write (`Users.afterChange`
 * provisioning a personal team). **On Postgres that pattern does not work** when
 * the failing statement shares the caller's transaction: a failed INSERT poisons
 * the whole transaction, so the later COMMIT fails anyway and the try/catch has
 * swallowed an error that still takes the order down with it. This is not
 * theoretical — an in-transaction version of this function failed four unrelated
 * specs, because `{ admins: true }` resolves the operator list and then inserts,
 * and a concurrently-deleted operator turns the FK check into a failed order.
 *
 * So `payload.create` below deliberately **omits `req`**, which is what makes it
 * run on its own connection, where a failure is genuinely just a failure.
 *
 * The constraint that buys: **this table may not hold a foreign key to anything a
 * trigger's transaction might have locked.** An FK to `teams` deadlocked outright —
 * see the note where that field used to be, in `Notifications/index.ts`. The
 * surviving `recipient` → `users` FK is safe only because no trigger fires from
 * inside a transaction that has written that user's row; check that before adding
 * one.
 *
 * The other cost is the converse, and it is real: a notification can survive a
 * primary write that rolled back, leaving a row that links to something which
 * never existed. That is a stale link on an error path, against a failed
 * notification killing a *paid order*, which is a support incident about money.
 * Recorded as `RISKS#notify-out-of-transaction`.
 *
 * Being total is what keeps every trigger to one line — no fifth copy of the same
 * try/catch to get subtly wrong — but it also means **a caller learns nothing
 * about whether this worked**. That is intentional: no trigger here has anything
 * useful to do with the failure of a notification.
 */
export const notify = async (
  req: PayloadRequest,
  input: NotifyInput,
): Promise<void> => {
  try {
    // Server-side escape hatch for seeds, migrations and test fixtures that build
    // orders and teams in bulk. `context` is not settable over HTTP, so this is
    // not a bypass a client can reach — the same guarantee `skipQuotaEnforcement`
    // relies on.
    if (req.context?.skipNotifications) return

    const resolved = await resolveRecipients(req, input.to)
    const excluded = new Set(input.exclude ?? [])
    const targets = [...new Set(resolved)].filter((id) => !excluded.has(id))
    if (!targets.length) return

    for (const recipientId of targets) {
      const dedupeKey = input.dedupe ? `${input.dedupe}:u${recipientId}` : null

      try {
        // Checked before the insert rather than caught after it — see `alreadySent`.
        if (dedupeKey && (await alreadySent(req, dedupeKey))) continue

        await req.payload.create({
          collection: 'notifications',
          data: {
            recipient: recipientId,
            event: input.event,
            title: input.title,
            body: input.body,
            url: input.url,
            status: 'unread',
            dedupeKey,
          },
          overrideAccess: true,
          // NOTE: no `req`. This is the line that keeps a failed notification from
          // poisoning the caller's transaction — see the docblock.
        })
      } catch (err) {
        // One recipient failing must not cost the others theirs. The commonest
        // cause is a recipient deleted between resolution and insert, which the FK
        // rejects; there is nothing to do about it but carry on.
        req.payload.logger.error(
          `notify: could not create a notification (event=${input.event} recipient=${recipientId}): ${
            err instanceof Error ? err.message : String(err)
          }`,
        )
        continue
      }

      await maybeEmail(req, recipientId, input)
    }
  } catch (err) {
    req.payload.logger.error(
      `notify: failed for event ${input.event}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
  }
}
