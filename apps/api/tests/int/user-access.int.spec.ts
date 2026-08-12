import type { Payload } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { User } from '@/payload-types'
import { createTestUser, deleteUsers, initPayload } from './helpers'

let payload: Payload

/**
 * Who may write a user record.
 *
 * The collection defined `read` and `create` and nothing else, and Payload's
 * default for an unspecified rule is `Boolean(user)` — so every authenticated
 * account could write every other one. Two things were reachable with a single
 * PATCH and an ordinary customer session, both verified against a running API
 * before this spec existed:
 *
 * - `{ roles: ['admin'] }` on your own record, and you are an admin.
 * - `{ password: '…' }` on the platform admin's record, and you are them.
 *
 * The fix is a *pair*: `canUpdateUser` still lets someone edit their own record,
 * because that is what `/account` is, and the field-level lock on `roles` is what
 * stops that being an escalation. Each test below fails if either half is removed,
 * which is the point of testing them together.
 *
 * Written against the local API with `overrideAccess: false` and an explicit
 * `user`, which is how a real request arrives — the default `overrideAccess: true`
 * would bypass the very rules under test and pass against a build with none.
 */
describe('User access control', () => {
  let customer: User
  let otherCustomer: User
  let designer: User
  let admin: User
  let sysAdmin: User

  beforeAll(async () => {
    payload = await initPayload()
    customer = await createTestUser(payload, { prefix: 'acc-cust', roles: ['user'] })
    otherCustomer = await createTestUser(payload, { prefix: 'acc-other', roles: ['user'] })
    designer = await createTestUser(payload, { prefix: 'acc-design', roles: ['designer'] })
    admin = await createTestUser(payload, { prefix: 'acc-admin', roles: ['admin'] })
    sysAdmin = await createTestUser(payload, {
      prefix: 'acc-sys',
      roles: ['system-admin'],
    })
  })

  const asUser = (actor: User) => ({ overrideAccess: false, user: actor }) as const

  describe('privilege escalation', () => {
    it('refuses a customer promoting themselves', async () => {
      const updated = await payload.update({
        collection: 'users',
        id: customer.id,
        data: { roles: ['admin'] },
        ...asUser(customer),
      })
      // The field is stripped rather than the write rejected, which is Payload's
      // field-access behaviour — so assert the *outcome*, not an exception. A
      // test expecting a throw would pass on a build that silently promoted them.
      expect(updated.roles).toEqual(['user'])
    })

    it('refuses a designer promoting themselves', async () => {
      const updated = await payload.update({
        collection: 'users',
        id: designer.id,
        data: { roles: ['admin', 'designer'] },
        ...asUser(designer),
      })
      expect(updated.roles).toEqual(['designer'])
    })

    it('lets an admin set roles, which is the whole point of the field', async () => {
      const updated = await payload.update({
        collection: 'users',
        id: customer.id,
        data: { roles: ['user', 'designer'] },
        ...asUser(admin),
      })
      expect(updated.roles).toEqual(['user', 'designer'])

      await payload.update({
        collection: 'users',
        id: customer.id,
        data: { roles: ['user'] },
        ...asUser(admin),
      })
    })
  })

  describe('account takeover', () => {
    it("refuses a customer writing another customer's record", async () => {
      await expect(
        payload.update({
          collection: 'users',
          id: otherCustomer.id,
          data: { password: 'taken-over-123' },
          ...asUser(customer),
        }),
      ).rejects.toThrow()
    })

    it("refuses a customer writing an admin's record", async () => {
      await expect(
        payload.update({
          collection: 'users',
          id: admin.id,
          data: { password: 'taken-over-123' },
          ...asUser(customer),
        }),
      ).rejects.toThrow()
    })

    it('refuses an admin writing another admin, or the platform operator', async () => {
      // Sideways and upwards are both closed: one admin must not be able to lock
      // another out, and neither may reach `system-admin`.
      const otherAdmin = await createTestUser(payload, {
        prefix: 'acc-admin2',
        roles: ['admin'],
      })
      await expect(
        payload.update({
          collection: 'users',
          id: otherAdmin.id,
          data: { name: 'Renamed' },
          ...asUser(admin),
        }),
      ).rejects.toThrow()

      await expect(
        payload.update({
          collection: 'users',
          id: sysAdmin.id,
          data: { name: 'Renamed' },
          ...asUser(admin),
        }),
      ).rejects.toThrow()

      await deleteUsers(payload, [otherAdmin.id])
    })
  })

  describe('what must keep working', () => {
    it('lets someone edit their own profile', async () => {
      const updated = await payload.update({
        collection: 'users',
        id: customer.id,
        data: { name: 'Chosen Name' },
        ...asUser(customer),
      })
      expect(updated.name).toEqual('Chosen Name')
    })

    it('lets the platform operator reach an admin', async () => {
      const updated = await payload.update({
        collection: 'users',
        id: admin.id,
        data: { name: 'Operator Renamed' },
        ...asUser(sysAdmin),
      })
      expect(updated.name).toEqual('Operator Renamed')
    })

    it('refuses a self-registration that asks for a privileged role', async () => {
      // Refused outright rather than quietly stripped: `canCreatePage` reads the
      // incoming `roles` and closes the door before the field lock is reached.
      // Worth pinning, because the two rules could plausibly be simplified into
      // one that only strips — and a silent strip is a weaker signal to whoever
      // is probing.
      const stamp = Date.now()
      await expect(
        payload.create({
          collection: 'users',
          data: {
            email: `selfreg-${stamp}@example.com`,
            username: `selfreg${stamp}`,
            password: 'changeme123',
            roles: ['admin'],
          },
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    })

    it('gives an ordinary self-registration the customer role', async () => {
      const stamp = Date.now()
      const registered = await payload.create({
        collection: 'users',
        data: {
          email: `selfreg-ok-${stamp}@example.com`,
          username: `selfregok${stamp}`,
          password: 'changeme123',
        },
        overrideAccess: false,
      })
      expect(registered.roles).toEqual(['user'])
      await deleteUsers(payload, [registered.id])
    })
  })

  describe('deletion', () => {
    it('refuses a customer deleting anyone, including themselves', async () => {
      await expect(
        payload.delete({
          collection: 'users',
          id: otherCustomer.id,
          ...asUser(customer),
        }),
      ).rejects.toThrow()

      // Self-deletion is closed too: erasure is a real feature, but it has to
      // tear down a personal team, its content and any live subscription, and an
      // access rule is not that.
      await expect(
        payload.delete({ collection: 'users', id: customer.id, ...asUser(customer) }),
      ).rejects.toThrow()
    })

    it('lets an admin delete a customer', async () => {
      const doomed = await createTestUser(payload, {
        prefix: 'acc-doomed',
        roles: ['user'],
      })
      await payload.delete({ collection: 'users', id: doomed.id, ...asUser(admin) })

      const found = await payload.find({
        collection: 'users',
        where: { id: { equals: doomed.id } },
        overrideAccess: true,
      })
      expect(found.totalDocs).toEqual(0)
    })
  })

  afterAll(async () => {
    await deleteUsers(payload, [
      customer?.id,
      otherCustomer?.id,
      designer?.id,
      admin?.id,
      sysAdmin?.id,
    ])
  })
})
