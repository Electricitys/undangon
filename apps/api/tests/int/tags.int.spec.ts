import { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Tag } from '@/payload-types'
import { tagsSyncHandler } from '@/collections/Tags/endpoints/sync-tags'
import { deleteDocs, deleteTagsBySlug, imageFile, initPayload, uid } from './helpers'

let payload: Payload

describe('Tags Service', () => {
  let tag: Tag
  const createdSlugs: string[] = []

  beforeAll(async () => {
    payload = await initPayload()
  })

  it('creates a tag', async () => {
    const slug = `tag-${uid()}`
    createdSlugs.push(slug)
    tag = await payload.create({
      collection: 'tags',
      data: { name: 'Test Tag', slug },
    })
    expect(tag.id).toBeDefined()
    expect(tag.name).toEqual('Test Tag')
    expect(tag.slug).toEqual(slug)
  })

  it('requires name and slug', async () => {
    await expect(
      // @ts-expect-error — omitting required fields on purpose
      payload.create({ collection: 'tags', data: { name: 'No slug' } }),
    ).rejects.toThrow()

    await expect(
      // @ts-expect-error — omitting required fields on purpose
      payload.create({ collection: 'tags', data: { slug: `only-slug-${uid()}` } }),
    ).rejects.toThrow()
  })

  it('enforces a unique slug', async () => {
    await expect(
      payload.create({
        collection: 'tags',
        data: { name: 'Duplicate', slug: tag.slug },
      }),
    ).rejects.toThrow()
  })

  it('finds, reads and updates', async () => {
    const list = await payload.find({
      collection: 'tags',
      where: { id: { equals: tag.id } },
    })
    expect(list.totalDocs).toEqual(1)

    const byId = await payload.findByID({ collection: 'tags', id: tag.id })
    expect(byId.slug).toEqual(tag.slug)

    const updated = await payload.update({
      collection: 'tags',
      id: tag.id,
      data: { name: 'Renamed Tag' },
    })
    expect(updated.name).toEqual('Renamed Tag')
  })

  it('deletes', async () => {
    const slug = `tag-del-${uid()}`
    const target = await payload.create({
      collection: 'tags',
      data: { name: 'To delete', slug },
    })
    await payload.delete({ collection: 'tags', id: target.id })
    const after = await payload.find({
      collection: 'tags',
      where: { id: { equals: target.id } },
    })
    expect(after.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await deleteTagsBySlug(payload, createdSlugs)
  })
})

describe('Tags sync-distinct-tags endpoint', () => {
  const createdMedia: number[] = []
  const createdSlugs: string[] = []

  // The handler reads `req.searchParams` and `req.payload`; it is a custom REST
  // endpoint, so it can't be reached through the Local API.
  const callHandler = async (query: string) => {
    const req = {
      payload,
      searchParams: new URLSearchParams(query),
    } as unknown as PayloadRequest
    const res = await tagsSyncHandler(req)
    return { status: res.status, body: await res.json() }
  }

  beforeAll(async () => {
    payload = await initPayload()
  })

  it('rejects a missing collection parameter', async () => {
    const { status } = await callHandler('')
    expect(status).toEqual(400)
  })

  it('404s for a table that does not exist', async () => {
    const { status, body } = await callHandler('collection=not_a_table')
    expect(status).toEqual(404)
    expect(body.errors?.[0]?.message).toContain('not found')
  })

  it('back-fills distinct tags from a source table into the tags collection', async () => {
    // Note the param is a Drizzle *table* name, not a Payload slug
    // (`media_thumbnails`, not `media-thumbnails`).
    const label = `Sync Tag ${uid()}`
    const slug = label.toLowerCase().trim().replace(/\s+/g, '-')
    createdSlugs.push(slug)

    const doc = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'sync source', tags: [label] },
    })
    createdMedia.push(doc.id)

    // The TagsField hook already creates the tag on write, so remove it first to
    // prove the endpoint itself is what restores it.
    await deleteTagsBySlug(payload, [slug])
    expect(
      (await payload.find({ collection: 'tags', where: { slug: { equals: slug } } })).totalDocs,
    ).toEqual(0)

    const { status, body } = await callHandler('collection=media')
    expect(status).toEqual(200)
    expect(body.success).toBe(true)
    expect(body.scannedDistinctCount).toBeGreaterThan(0)

    const restored = await payload.find({
      collection: 'tags',
      where: { slug: { equals: slug } },
    })
    expect(restored.totalDocs).toEqual(1)
    expect(restored.docs[0]?.name).toEqual(label)
  })

  it('is idempotent — a second run inserts nothing new', async () => {
    const { body } = await callHandler('collection=media')
    expect(body.success).toBe(true)
    expect(body.insertedCount).toEqual(0)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', createdMedia)
    await deleteTagsBySlug(payload, createdSlugs)
  })
})
