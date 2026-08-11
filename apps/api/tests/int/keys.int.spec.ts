import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Key, User } from '@/payload-types'
import { authNormalize } from '@/utils/user-normalize'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

/** A relationship may come back populated or as a bare id, depending on depth. */
const relId = (value: unknown): number | undefined =>
  value == null
    ? undefined
    : typeof value === 'object'
      ? (value as { id?: number }).id
      : (value as number)

describe('Keys Service', () => {
  let user: User
  let key: Key
  const created: number[] = []
  const templates: number[] = []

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

  it('files content under the key owner, not under the key itself', async () => {
    // The regression this locks down. Every `owner` field used to default to
    // `req.user?.id`, which under API-key auth is the *key's* id — so content
    // created with a key was filed against a user that does not exist, and
    // Postgres rejected the insert with a foreign-key violation on
    // `templates_owner_id_users_id_fk`. A 500 was the lucky outcome; where the
    // two sequences happened to collide it would have silently filed the row
    // under an unrelated user. `OwnerField` routes the default through
    // `authNormalize`, which is the only thing that knows a credential may be a
    // key.
    const credential = await payload.findByID({ collection: 'keys', id: key.id, depth: 1 })

    const template = await payload.create({
      collection: 'templates',
      data: { title: `Key-owned template ${uid()}` },
      req: { user: credential } as never,
    })
    templates.push(template.id)

    expect(relId(template.owner)).toEqual(user.id)
    // `team` came from `attachTeamBeforeChange`, which always went through
    // `authNormalize` — it resolving correctly while `owner` did not is exactly
    // what made the bug legible.
    expect(relId(template.team)).toBeDefined()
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
    await deleteDocs(payload, 'templates', templates)
    await deleteDocs(payload, 'keys', created)
    await deleteUsers(payload, [user?.id])
  })
})
