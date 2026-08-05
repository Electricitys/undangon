import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Key, User } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

describe('Keys Service', () => {
  let user: User
  let key: Key
  const created: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    user = await createTestUser(payload, { prefix: 'key', roles: ['user'] })
  })

  it('creates an API key owned by a user', async () => {
    // Payload does not mint the key for you — the seed supplies one explicitly
    // (see src/seeds/first-users.ts), so tests do the same.
    const apiKey = crypto.randomUUID()
    key = await payload.create({
      collection: 'keys',
      data: {
        name: `Test Key ${uid()}`,
        owner: user.id,
        enableAPIKey: true,
        apiKey,
      },
    })
    created.push(key.id)

    expect(key.id).toBeDefined()
    expect(key.enableAPIKey).toBe(true)
    expect(key.apiKey).toEqual(apiKey)
    expect((key.owner as User)?.id ?? key.owner).toEqual(user.id)
  })

  it('requires an owner', async () => {
    await expect(
      // @ts-expect-error — `owner` is required and has no default
      payload.create({
        collection: 'keys',
        data: { name: 'Ownerless key' },
      }),
    ).rejects.toThrow()
  })

  it('cannot be used with the local (password) strategy', async () => {
    // `disableLocalStrategy: true` — these are API-key-only credentials.
    await expect(
      payload.login({
        collection: 'keys',
        data: { email: 'nope@example.com', password: 'changeme' },
      }),
    ).rejects.toThrow()
  })

  it('resolves to its owning user through authNormalize', async () => {
    // API-key auth surfaces the key doc as `req.user`; access control relies on
    // authNormalize unwrapping the owner.
    const populated = await payload.findByID({ collection: 'keys', id: key.id, depth: 1 })
    const normalized = authNormalize(populated as never)
    expect(normalized?.user?.id).toEqual(user.id)
    expect(normalized?.key?.id).toEqual(key.id)
  })

  it('treats a plain user as itself in authNormalize', async () => {
    const normalized = authNormalize(user as never)
    expect(normalized?.user?.id).toEqual(user.id)
    expect(normalized?.key).toBeNull()
  })

  it('finds, updates and deletes', async () => {
    const list = await payload.find({
      collection: 'keys',
      where: { id: { equals: key.id } },
    })
    expect(list.totalDocs).toEqual(1)

    const updated = await payload.update({
      collection: 'keys',
      id: key.id,
      data: { name: 'Renamed Key' },
    })
    expect(updated.name).toEqual('Renamed Key')

    const target = await payload.create({
      collection: 'keys',
      data: { name: `To delete ${uid()}`, owner: user.id },
    })
    await payload.delete({ collection: 'keys', id: target.id })
    const after = await payload.find({
      collection: 'keys',
      where: { id: { equals: target.id } },
    })
    expect(after.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'keys', created)
    await deleteUsers(payload, [user?.id])
  })
})
