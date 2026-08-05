import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Block, Tag, User } from '@/payload-types'
import {
  createTestUser,
  deleteDocs,
  deleteTagsBySlug,
  deleteUsers,
  initPayload,
  uid,
} from './helpers'

let payload: Payload

/** Satisfies `blocksDataJSONSchema` (requires id/label/content, no extra keys). */
const validContent = (label = 'Hero') => ({
  id: `block-${uid()}`,
  label,
  content: '<section><h1>Hello</h1></section>',
  attributes: { class: 'p-2' },
})

describe('Blocks Service', () => {
  let user: User
  let block: Block
  let tag: Tag
  const created: number[] = []
  const createdSlugs: string[] = []

  beforeAll(async () => {
    payload = await initPayload()
    user = await createTestUser(payload, { prefix: 'block', roles: ['designer'] })
    const slug = `block-tag-${uid()}`
    createdSlugs.push(slug)
    tag = await payload.create({
      collection: 'tags',
      data: { name: 'Block Tag', slug },
    })
  })

  it('creates a block with schema-valid content', async () => {
    block = await payload.create({
      collection: 'blocks',
      data: {
        title: 'Test Block',
        description: 'A block for tests',
        slug: `test-block-${uid()}`,
        content: validContent(),
        tags: [tag.id],
      },
      user,
    })
    created.push(block.id)

    expect(block.id).toBeDefined()
    expect(block.title).toEqual('Test Block')
    // `visibility` defaults to private.
    expect(block.visibility).toEqual('private')
    expect((block.owner as User)?.id ?? block.owner).toEqual(user.id)
  })

  it('requires a title', async () => {
    await expect(
      // @ts-expect-error — omitting the required `title`
      payload.create({
        collection: 'blocks',
        data: { content: validContent() },
      }),
    ).rejects.toThrow()
  })

  it('rejects content that violates the JSON schema', async () => {
    // `additionalProperties: false` — an unknown key must be rejected at save time.
    const invalidContent = { ...validContent(), nope: true } as unknown as Block['content']
    await expect(
      payload.create({
        collection: 'blocks',
        data: { title: 'Bad content', content: invalidContent },
      }),
    ).rejects.toThrow()
  })

  it('enforces a unique slug', async () => {
    const slug = `dup-block-${uid()}`
    const first = await payload.create({
      collection: 'blocks',
      data: { title: 'First', slug, content: validContent() },
    })
    created.push(first.id)

    await expect(
      payload.create({
        collection: 'blocks',
        data: { title: 'Second', slug, content: validContent() },
      }),
    ).rejects.toThrow()
  })

  it('links tags as a relationship', async () => {
    const fetched = await payload.findByID({
      collection: 'blocks',
      id: block.id,
      depth: 1,
    })
    const tags = (fetched.tags ?? []) as Tag[]
    expect(tags.some((t) => (typeof t === 'object' ? t.id : t) === tag.id)).toBe(true)
  })

  it('records versions (maxPerDoc 10)', async () => {
    await payload.update({
      collection: 'blocks',
      id: block.id,
      data: { title: 'Test Block v2' },
    })
    const versions = await payload.findVersions({
      collection: 'blocks',
      where: { parent: { equals: block.id } },
    })
    expect(versions.totalDocs).toBeGreaterThan(0)
  })

  it('finds, updates visibility and deletes', async () => {
    const updated = await payload.update({
      collection: 'blocks',
      id: block.id,
      data: { visibility: 'public' },
    })
    expect(updated.visibility).toEqual('public')

    const target = await payload.create({
      collection: 'blocks',
      data: { title: 'To delete', content: validContent() },
    })
    await payload.delete({ collection: 'blocks', id: target.id })
    const after = await payload.find({
      collection: 'blocks',
      where: { id: { equals: target.id } },
    })
    expect(after.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'blocks', created)
    await deleteTagsBySlug(payload, createdSlugs)
    await deleteUsers(payload, [user?.id])
  })
})
