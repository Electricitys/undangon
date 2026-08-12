import { Payload, PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Notification, Team, User } from '@/payload-types'
import { NotificationsReadAllHandler } from '@/collections/Notifications/endpoints/notifications-read-all'
import { TeamJoinDecideHandler, TeamJoinHandler } from '@/collections/Teams/endpoints/team-join'
import { dispatchNotificationEmail } from '@/utils/notify-email'
import { notify } from '@/utils/notify'
import { __resetRateLimits } from '@/utils/rate-limit'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  grantTeamSeats,
  initPayload,
  uid,
} from './helpers'

let payload: Payload

/**
 * In-app notifications.
 *
 * ## The assertions that matter
 *
 * Three of these are the reason the spec exists, and they are all about *reach*:
 * a notification body carries somebody else's order number and amount, so the
 * question this collection has to answer correctly is "who can see this row".
 *
 * 1. Another user gets **zero** rows.
 * 2. **An admin gets zero rows too.** `Notifications/access.ts` is the only read
 *    rule in the repo without an `isAdmin → true` short-circuit, and that is
 *    deliberate. This test is what stops the "inconsistency" being tidied away.
 * 3. A recipient may mark their own read and may **not** rewrite one — the same
 *    field-immutability property the wishes spec calls its most important.
 *
 * The last test ("does not claim an email was sent") reads as paranoid. It is the
 * executable form of the docblock in `utils/notify-email.ts`, and it is what fails
 * if someone stubs in a fake send: the honest partial state is a *feature* here,
 * and a feature with no test is a feature that regresses.
 */
describe('Notifications', () => {
  let alice: User
  let bob: User
  let admin: User
  let otherAdmin: User

  const createdNotifications: number[] = []
  const createdOrders: number[] = []
  const createdTeams: number[] = []
  const createdPlans: number[] = []
  const createdSubscriptions: number[] = []
  const createdJoinRequests: number[] = []

  /** A request that looks like it came from `user`, for the endpoint handlers. */
  const asUser = (user: User | null, routeParams: Record<string, unknown> = {}, body?: unknown) =>
    ({
      payload,
      user,
      routeParams,
      url: '',
      context: {},
      headers: new Headers(),
      json: async () => body,
    }) as unknown as PayloadRequest

  /** Everything currently addressed to this person, newest first. */
  const inbox = async (user: User): Promise<Notification[]> => {
    const found = await payload.find({
      collection: 'notifications',
      where: { recipient: { equals: user.id } },
      sort: '-createdAt',
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })
    found.docs.forEach((doc) => {
      if (!createdNotifications.includes(doc.id)) createdNotifications.push(doc.id)
    })
    return found.docs as Notification[]
  }

  /**
   * Writes one row straight to the collection, bypassing `notify()`.
   *
   * `event` is a value no trigger produces, so a fixture can never be mistaken for
   * — or counted alongside — a notification a trigger actually created. The first
   * draft of this spec used `order_received` here and every fan-out assertion
   * silently counted its own fixtures.
   */
  const seed = async (
    recipient: User,
    overrides: Partial<Notification> = {},
  ): Promise<Notification> => {
    const doc = (await payload.create({
      collection: 'notifications',
      data: {
        recipient: recipient.id,
        event: 'spec_fixture',
        title: `Fixture ${uid()}`,
        body: 'Original body',
        status: 'unread',
        ...overrides,
      } as never,
      overrideAccess: true,
    })) as Notification
    createdNotifications.push(doc.id)
    return doc
  }

  beforeAll(async () => {
    payload = await initPayload()

    alice = await createTestUser(payload, { prefix: 'notif-alice' })
    bob = await createTestUser(payload, { prefix: 'notif-bob' })
    admin = await createTestUser(payload, { prefix: 'notif-admin', roles: ['admin'] })
    otherAdmin = await createTestUser(payload, {
      prefix: 'notif-admin2',
      roles: ['system-admin'],
    })
  })

  beforeEach(() => {
    __resetRateLimits()
  })

  afterAll(async () => {
    await deleteDocs(payload, 'notifications', createdNotifications)
    await deleteDocs(payload, 'team-join-requests', createdJoinRequests)
    await deleteDocs(payload, 'orders', createdOrders)
    await deleteDocs(payload, 'subscriptions', createdSubscriptions)
    await deleteDocs(payload, 'plans', createdPlans)
    await deleteDocs(payload, 'teams', createdTeams)
    await deleteUsers(payload, [alice?.id, bob?.id, admin?.id, otherAdmin?.id])
  })

  describe('access', () => {
    it('does not let another user read a notification', async () => {
      const row = await seed(alice)

      const found = await payload.find({
        collection: 'notifications',
        where: { id: { equals: row.id } },
        overrideAccess: false,
        user: bob,
      })

      expect(found.totalDocs).toBe(0)
    })

    /**
     * The deliberate departure from every other access rule in this repo. If this
     * test ever fails because somebody added `if (isAdmin(...)) return true` for
     * consistency, the fix is to delete the short-circuit, not the test.
     */
    it('does not let an admin read someone else’s notification', async () => {
      const row = await seed(alice)

      const found = await payload.find({
        collection: 'notifications',
        where: { id: { equals: row.id } },
        overrideAccess: false,
        user: admin,
      })

      expect(found.totalDocs).toBe(0)
    })

    it('lets the recipient read their own', async () => {
      const row = await seed(alice)

      const found = await payload.find({
        collection: 'notifications',
        where: { id: { equals: row.id } },
        overrideAccess: false,
        user: alice,
      })

      expect(found.totalDocs).toBe(1)
    })

    /**
     * `canReadNotification` returns `false` rather than an empty `Where` for an
     * anonymous caller, and Payload turns a hard `false` into a thrown Forbidden
     * instead of an empty page. Asserted as a rejection so the difference is
     * recorded rather than discovered.
     */
    it('refuses an anonymous read', async () => {
      await seed(alice)

      await expect(
        payload.find({ collection: 'notifications', overrideAccess: false }),
      ).rejects.toThrow(/not allowed/i)
    })

    it('does not let another user mark it read', async () => {
      const row = await seed(alice)

      await expect(
        payload.update({
          collection: 'notifications',
          id: row.id,
          data: { status: 'read' },
          overrideAccess: false,
          user: bob,
        }),
      ).rejects.toThrow()
    })

    it('does not let another user delete it', async () => {
      const row = await seed(alice)

      await expect(
        payload.delete({
          collection: 'notifications',
          id: row.id,
          overrideAccess: false,
          user: bob,
        }),
      ).rejects.toThrow()
    })

    it('refuses a direct create by a non-admin', async () => {
      await expect(
        payload.create({
          collection: 'notifications',
          data: {
            recipient: bob.id,
            event: 'order_received',
            title: 'Planted',
            status: 'unread',
          } as never,
          overrideAccess: false,
          user: alice,
        }),
      ).rejects.toThrow()
    })
  })

  describe('read state', () => {
    it('stamps readAt on the edge into read, and clears it on the way back', async () => {
      const row = await seed(alice)
      expect(row.readAt).toBeFalsy()

      const read = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: { status: 'read' },
        overrideAccess: false,
        user: alice,
      })
      expect(read.status).toBe('read')
      expect(read.readAt).toBeTruthy()

      const unread = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: { status: 'unread' },
        overrideAccess: true,
      })
      expect(unread.readAt).toBeFalsy()
    })

    it('does not move readAt when an already-read notification is re-marked', async () => {
      const row = await seed(alice)
      const first = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: { status: 'read' },
        overrideAccess: true,
      })

      const again = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: { status: 'read' },
        overrideAccess: true,
      })

      expect(again.readAt).toBe(first.readAt)
    })

    /**
     * The forgery assertion. `access.update` has to admit the recipient so they can
     * write `status`, and a collection rule cannot see *which* field is written —
     * so without the field-level rules, "mark as read" is also "edit the alert
     * about your own overdue order".
     */
    it('does not let the recipient rewrite the title, body, url or event', async () => {
      const row = await seed(alice)

      const updated = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: {
          status: 'read',
          title: 'Forged title',
          body: 'Forged body',
          url: '/forged',
          event: 'order_paid',
        } as never,
        overrideAccess: false,
        user: alice,
      })

      expect(updated.status).toBe('read')
      expect(updated.title).toBe(row.title)
      expect(updated.body).toBe('Original body')
      expect(updated.event).toBe('spec_fixture')
      expect(updated.url).toBeFalsy()
    })

    it('does not let the recipient reassign a notification to someone else', async () => {
      const row = await seed(alice)

      const updated = await payload.update({
        collection: 'notifications',
        id: row.id,
        data: { recipient: bob.id } as never,
        overrideAccess: false,
        user: alice,
        depth: 0,
      })

      expect(updated.recipient).toBe(alice.id)
    })
  })

  describe('notify()', () => {
    it('writes one row per operator and none for a plain user', async () => {
      const title = `Admin fan-out ${uid()}`
      await notify(asUser(admin), {
        event: 'order_received',
        to: { admins: true },
        title,
      })

      // Counted by title, not by event: every assertion here reads a *cumulative*
      // inbox, so anything scoped only to an event kind also counts rows other
      // tests in this file created.
      const countFor = async (user: User) =>
        (await inbox(user)).filter((doc) => doc.title === title).length

      expect(await countFor(admin)).toBe(1)
      expect(await countFor(otherAdmin)).toBe(1)
      expect(await countFor(alice)).toBe(0)
      expect(await countFor(bob)).toBe(0)
    })

    it('creates one row for a repeated dedupe key, and does not throw', async () => {
      const key = `spec:${uid()}`

      await notify(asUser(alice), {
        event: 'order_paid',
        to: { userIds: [alice.id] },
        title: 'Deduped',
        dedupe: key,
      })
      await notify(asUser(alice), {
        event: 'order_paid',
        to: { userIds: [alice.id] },
        title: 'Deduped',
        dedupe: key,
      })

      const rows = (await inbox(alice)).filter(
        (doc) => doc.dedupeKey === `${key}:u${alice.id}`,
      )
      expect(rows.length).toBe(1)
    })

    it('drops excluded recipients', async () => {
      const title = `Excluded ${uid()}`
      await notify(asUser(alice), {
        event: 'team_member_added',
        to: { userIds: [alice.id, bob.id] },
        title,
        exclude: [alice.id],
      })

      expect((await inbox(alice)).some((d) => d.title === title)).toBe(false)
      expect((await inbox(bob)).some((d) => d.title === title)).toBe(true)
    })

    /** Total by design: no trigger has anything useful to do with a failure. */
    it('does not throw for a team that does not exist', async () => {
      await expect(
        notify(asUser(alice), {
          event: 'team_member_added',
          to: { teamId: 999_999_999 },
          title: 'Nowhere',
        }),
      ).resolves.toBeUndefined()
    })

    it('does not throw when the recipient does not exist', async () => {
      await expect(
        notify(asUser(alice), {
          event: 'order_paid',
          to: { userIds: [999_999_999] },
          title: 'Nobody',
        }),
      ).resolves.toBeUndefined()
    })

    it('writes nothing when skipNotifications is set on the request context', async () => {
      const title = `Suppressed ${uid()}`
      const req = asUser(alice)
      req.context.skipNotifications = true

      await notify(req, {
        event: 'order_paid',
        to: { userIds: [alice.id] },
        title,
      })

      expect((await inbox(alice)).some((d) => d.title === title)).toBe(false)
    })
  })

  describe('order triggers', () => {
    it('tells every operator that an order arrived, then tells the buyer it was paid', async () => {
      const personal = await ensurePersonalTeam(payload, alice.id)

      const order = await payload.create({
        collection: 'orders',
        data: {
          type: 'subscription',
          status: 'pending',
          team: personal.id,
          requestedBy: alice.id,
          amountCents: 150_000,
          currency: 'IDR',
        },
        overrideAccess: true,
      })
      createdOrders.push(order.id)

      const received = (await inbox(admin)).filter(
        (doc) => doc.event === 'order_received' && doc.title.includes(order.orderNumber ?? ''),
      )
      expect(received.length).toBe(1)
      expect(received[0]?.url).toBe('/admin/orders')
      expect((await inbox(otherAdmin)).some((d) => d.title.includes(order.orderNumber ?? ''))).toBe(
        true,
      )
      // The buyer is not told about their own request arriving. Scoped to *this*
      // order, since the inbox is cumulative across this file.
      expect(
        (await inbox(alice)).some(
          (d) => d.event === 'order_received' && d.title.includes(order.orderNumber ?? ''),
        ),
      ).toBe(false)

      await payload.update({
        collection: 'orders',
        id: order.id,
        data: { status: 'paid' },
        overrideAccess: true,
      })

      const paidFor = async () =>
        (await inbox(alice)).filter(
          (doc) =>
            doc.event === 'order_paid' && doc.title.includes(order.orderNumber ?? ''),
        )

      const paid = await paidFor()
      expect(paid.length).toBe(1)
      expect(paid[0]?.url).toBe('/billing')

      // Editing a paid order's note must not re-announce it — the dedupe path.
      await payload.update({
        collection: 'orders',
        id: order.id,
        data: { note: 'Matched bank ref 12345' },
        overrideAccess: true,
      })

      expect((await paidFor()).length).toBe(1)

      // Clean up whatever provisioning granted, so `afterAll` can drop the team.
      const subs = await payload.find({
        collection: 'subscriptions',
        where: { team: { equals: personal.id } },
        limit: 10,
        overrideAccess: true,
      })
      subs.docs.forEach((doc) => createdSubscriptions.push(doc.id))
    })

    it('does not notify the buyer when they cancel their own order', async () => {
      const personal = await ensurePersonalTeam(payload, bob.id)

      const order = await payload.create({
        collection: 'orders',
        data: {
          type: 'template_purchase',
          status: 'pending',
          team: personal.id,
          requestedBy: bob.id,
          amountCents: 50_000,
        },
        overrideAccess: true,
      })
      createdOrders.push(order.id)

      await payload.update({
        collection: 'orders',
        id: order.id,
        data: { status: 'canceled' },
        overrideAccess: true,
        user: bob,
      })

      expect((await inbox(bob)).some((doc) => doc.event === 'order_canceled')).toBe(false)
    })

    it('tells the buyer when an operator cancels their order', async () => {
      const personal = await ensurePersonalTeam(payload, bob.id)

      const order = await payload.create({
        collection: 'orders',
        data: {
          type: 'template_purchase',
          status: 'pending',
          team: personal.id,
          requestedBy: bob.id,
          amountCents: 50_000,
        },
        overrideAccess: true,
      })
      createdOrders.push(order.id)

      await payload.update({
        collection: 'orders',
        id: order.id,
        data: { status: 'canceled' },
        overrideAccess: true,
        user: admin,
      })

      expect((await inbox(bob)).some((doc) => doc.event === 'order_canceled')).toBe(true)
    })
  })

  describe('team triggers', () => {
    it('tells the owner about a join request, and the requester about the decision', async () => {
      const team = (await payload.create({
        collection: 'teams',
        data: { name: `Notif Team ${uid()}`, owner: alice.id },
        overrideAccess: true,
        user: alice,
      })) as Team
      createdTeams.push(team.id)

      const seats = await grantTeamSeats(payload, team.id, 3)
      createdPlans.push(seats.planId)
      createdSubscriptions.push(seats.subscriptionId)

      const fresh = (await payload.findByID({
        collection: 'teams',
        id: team.id,
        depth: 0,
        overrideAccess: true,
      })) as Team

      const joinRes = await TeamJoinHandler(asUser(bob, { code: fresh.joinCode }))
      expect(joinRes.status).toBe(201)
      const joinBody = (await joinRes.json()) as { id: number }
      createdJoinRequests.push(joinBody.id)

      const requestNotices = (await inbox(alice)).filter(
        (doc) => doc.event === 'join_request_received',
      )
      expect(requestNotices.length).toBe(1)
      expect(requestNotices[0]?.title).toContain(fresh.name)
      // Nobody tells the requester that they asked.
      expect((await inbox(bob)).some((doc) => doc.event === 'join_request_received')).toBe(false)

      const decideRes = await TeamJoinDecideHandler(
        asUser(alice, { id: String(joinBody.id) }, { decision: 'approved' }),
      )
      expect(decideRes.status).toBe(200)

      const decided = (await inbox(bob)).filter((doc) => doc.event === 'join_request_decided')
      expect(decided.length).toBe(1)
      expect(decided[0]?.title).toContain(fresh.name)

      // The approver is not told about their own click...
      expect((await inbox(alice)).some((doc) => doc.event === 'join_request_decided')).toBe(false)
      // ...and the approved person is told once, not also by `team_member_added`.
      // Scoped to this team's name, because other tests here send that event too.
      expect(
        (await inbox(bob)).some(
          (doc) => doc.event === 'team_member_added' && (doc.title ?? '').includes(fresh.name),
        ),
      ).toBe(false)
    })

    it('tells someone they were added to a team directly', async () => {
      const team = (await payload.create({
        collection: 'teams',
        data: { name: `Direct Add ${uid()}`, owner: alice.id },
        overrideAccess: true,
        user: alice,
      })) as Team
      createdTeams.push(team.id)

      const seats = await grantTeamSeats(payload, team.id, 3)
      createdPlans.push(seats.planId)
      createdSubscriptions.push(seats.subscriptionId)

      const current = (await payload.findByID({
        collection: 'teams',
        id: team.id,
        depth: 0,
        overrideAccess: true,
      })) as Team

      await payload.update({
        collection: 'teams',
        id: team.id,
        data: {
          members: [...(current.members ?? []), { member: bob.id, role: ['member'] as const }],
        },
        overrideAccess: true,
        user: alice,
      })

      const added = (await inbox(bob)).filter(
        (doc) => doc.event === 'team_member_added' && doc.title.includes(current.name),
      )
      expect(added.length).toBe(1)
      // The owner who did the adding is not told.
      expect((await inbox(alice)).some((doc) => doc.title.includes(`added to ${current.name}`))).toBe(
        false,
      )
    })
  })

  describe('POST /notifications/read-all', () => {
    it('marks only the caller’s unread notifications', async () => {
      const aliceOne = await seed(alice)
      const aliceTwo = await seed(alice)
      const bobOne = await seed(bob)

      const res = await NotificationsReadAllHandler(asUser(alice))
      expect(res.status).toBe(200)

      const after = async (id: number) =>
        payload.findByID({ collection: 'notifications', id, overrideAccess: true })

      expect((await after(aliceOne.id)).status).toBe('read')
      expect((await after(aliceTwo.id)).status).toBe('read')
      expect((await after(bobOne.id)).status).toBe('unread')
    })

    it('refuses an anonymous caller', async () => {
      const res = await NotificationsReadAllHandler(asUser(null))
      expect(res.status).toBe(403)
    })
  })

  describe('email', () => {
    /**
     * The executable form of the docblock in `utils/notify-email.ts`. Email is a
     * deliberately partial seam; this is what fails if someone replaces the no-op
     * with something that claims to have sent.
     */
    it('does not claim an email was sent', async () => {
      const result = await dispatchNotificationEmail(asUser(alice), {
        event: 'order_paid',
        recipientId: alice.id,
        title: 'Anything',
      })

      expect(result).toEqual({ sent: false, reason: 'no-transport' })
    })

    it('exposes no delivery field a row could use to claim a send', async () => {
      const row = await seed(alice)

      // If a future change adds `emailSentAt`/`emailStatus` columns, they must
      // arrive together with the code that writes them — see notify-email.ts.
      expect(Object.keys(row)).not.toContain('emailSentAt')
      expect(Object.keys(row)).not.toContain('emailStatus')
      expect(Object.keys(row)).not.toContain('emailQueuedAt')
    })

    it('is off by default, because a default-on switch on a dead channel misleads', async () => {
      const fresh = await payload.findByID({
        collection: 'users',
        id: alice.id,
        overrideAccess: true,
      })

      expect(fresh.notifications?.emailEnabled ?? false).toBe(false)
    })

    it('stores the preference, and notifying still writes the in-app row', async () => {
      await payload.update({
        collection: 'users',
        id: alice.id,
        data: { notifications: { emailEnabled: true } },
        overrideAccess: true,
      })

      const reloaded = await payload.findByID({
        collection: 'users',
        id: alice.id,
        overrideAccess: true,
      })
      expect(reloaded.notifications?.emailEnabled).toBe(true)

      const title = `With email on ${uid()}`
      await notify(asUser(alice), {
        event: 'order_paid',
        to: { userIds: [alice.id] },
        title,
      })

      expect((await inbox(alice)).some((doc) => doc.title === title)).toBe(true)

      await payload.update({
        collection: 'users',
        id: alice.id,
        data: { notifications: { emailEnabled: false } },
        overrideAccess: true,
      })
    })
  })

  describe('cascade', () => {
    it('removes a user’s notifications with the user', async () => {
      const doomed = await createTestUser(payload, { prefix: 'notif-doomed' })
      const row = await seed(doomed)

      await payload.delete({ collection: 'users', id: doomed.id, overrideAccess: true })

      const found = await payload.find({
        collection: 'notifications',
        where: { id: { equals: row.id } },
        overrideAccess: true,
      })

      expect(found.totalDocs).toBe(0)
    })
  })
})
