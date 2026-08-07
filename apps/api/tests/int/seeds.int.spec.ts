import { Payload } from 'payload'
import { describe, it, beforeAll, expect } from 'vitest'
import { initPayload } from './helpers'

let payload: Payload

/**
 * The seed runs from `onInit`, so simply booting Payload in `beforeAll` is
 * enough to exercise it. These assertions guard the two things that actually
 * bite: a platform role silently never getting provisioned, and the seed
 * re-running into duplicates.
 */
describe('Platform user seed', () => {
  beforeAll(async () => {
    payload = await initPayload()
  })

  it.each([
    ['admin', 'admin'],
    ['sys-admin', 'system-admin'],
  ])('provisions `%s` with the %s role', async (username, role) => {
    const found = await payload.find({
      collection: 'users',
      where: { username: { equals: username } },
      depth: 0,
      overrideAccess: true,
    })

    expect(found.totalDocs).toEqual(1)
    expect(found.docs[0]?.roles).toContain(role)
  })

  it('is idempotent — a second run creates no duplicates', async () => {
    // `initPayload` caches, so re-invoking the seed directly is the only way to
    // prove the find-or-create actually matches instead of always inserting.
    const { seedFirstUser } = await import('@/seeds/first-users')
    await seedFirstUser(payload)

    const found = await payload.find({
      collection: 'users',
      where: { username: { in: ['admin', 'sys-admin'] } },
      depth: 0,
      overrideAccess: true,
      limit: 100,
    })
    expect(found.totalDocs).toEqual(2)
  })

  it('keeps system-admin distinct from admin', async () => {
    const sys = await payload.find({
      collection: 'users',
      where: { username: { equals: 'sys-admin' } },
      depth: 0,
      overrideAccess: true,
    })
    // `system-admin` is the platform-operator role and is deliberately excluded
    // from DESIGNER_ROLES on the web side, so it must not also carry `admin`.
    expect(sys.docs[0]?.roles).not.toContain('admin')
  })
})
