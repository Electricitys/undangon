import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { createTestUser, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

describe('Settings Global', () => {
  let original: { publicApiKey?: string; privateApiKey?: string } = {}
  const cleanupUserIds: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    // Snapshot so this suite leaves the environment exactly as it found it.
    original = await payload
      .findGlobal({ slug: 'settings-global' })
      .catch(() => ({}) as never)

    // If the global has never been written, seed placeholders so the suite has
    // something to restore to instead of leaving test values behind.
    if (!original?.publicApiKey || !original?.privateApiKey) {
      original = await payload.updateGlobal({
        slug: 'settings-global',
        data: { publicApiKey: 'unset', privateApiKey: 'unset' },
      })
    }
  })

  it('updates and reads back both keys', async () => {
    const publicApiKey = `pub-${uid()}`
    const privateApiKey = `priv-${uid()}`

    const updated = await payload.updateGlobal({
      slug: 'settings-global',
      data: { publicApiKey, privateApiKey },
    })
    expect(updated.publicApiKey).toEqual(publicApiKey)

    const read = await payload.findGlobal({ slug: 'settings-global' })
    expect(read.publicApiKey).toEqual(publicApiKey)
    expect(read.privateApiKey).toEqual(privateApiKey)
  })

  it('requires both keys', async () => {
    await expect(
      payload.updateGlobal({
        slug: 'settings-global',
        // @ts-expect-error — `privateApiKey` is required
        data: { publicApiKey: `pub-${uid()}`, privateApiKey: null },
      }),
    ).rejects.toThrow()
  })

  it('is not readable anonymously', async () => {
    // These are service credentials — anonymous access must be refused.
    await expect(
      payload.findGlobal({ slug: 'settings-global', overrideAccess: false }),
    ).rejects.toThrow(/Forbidden|not allowed/i)
  })

  it('is not readable by a non-admin user', async () => {
    const user = await createTestUser(payload, { prefix: 'settings', roles: ['user'] })
    cleanupUserIds.push(user.id)

    await expect(
      payload.findGlobal({ slug: 'settings-global', overrideAccess: false, user }),
    ).rejects.toThrow(/Forbidden|not allowed/i)
  })

  it('is readable by an admin, including the private key', async () => {
    const admin = await createTestUser(payload, { prefix: 'settings-admin', roles: ['admin'] })
    cleanupUserIds.push(admin.id)

    const read = await payload.findGlobal({
      slug: 'settings-global',
      overrideAccess: false,
      user: admin,
    })
    expect(read.publicApiKey).toBeTruthy()
    expect(read.privateApiKey).toBeTruthy()
  })

  it('cannot be updated by a non-admin user', async () => {
    const user = await createTestUser(payload, { prefix: 'settings-nu', roles: ['designer'] })
    cleanupUserIds.push(user.id)

    await expect(
      payload.updateGlobal({
        slug: 'settings-global',
        data: { publicApiKey: `hijack-${uid()}`, privateApiKey: `hijack-${uid()}` },
        overrideAccess: false,
        user,
      }),
    ).rejects.toThrow(/Forbidden|not allowed/i)
  })

  afterAll(async () => {
    await deleteUsers(payload, cleanupUserIds)
    if (original?.publicApiKey && original?.privateApiKey) {
      await payload
        .updateGlobal({
          slug: 'settings-global',
          data: {
            publicApiKey: original.publicApiKey,
            privateApiKey: original.privateApiKey,
          },
        })
        .catch(() => undefined)
    }
  })
})
