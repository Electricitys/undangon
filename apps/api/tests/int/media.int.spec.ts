import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Media, MediaThumbnail, User } from '@/payload-types'
import {
  audioFile,
  createTestUser,
  deleteDocs,
  deleteTagsBySlug,
  deleteUsers,
  imageFile,
  initPayload,
  textFile,
  uid,
} from './helpers'

let payload: Payload

describe('Media Service', () => {
  let user: User
  let media: Media
  const createdMedia: number[] = []
  const createdTagSlugs: string[] = []

  beforeAll(async () => {
    payload = await initPayload()
    user = await createTestUser(payload, { prefix: 'media', roles: ['user', 'designer'] })
  })

  it('uploads an image and derives the configured image sizes', async () => {
    media = await payload.create({
      collection: 'media',
      file: await imageFile(`media-${uid()}.png`),
      data: { alt: 'A pixel' },
      user,
    })
    createdMedia.push(media.id)

    expect(media.id).toBeDefined()
    expect(media.alt).toEqual('A pixel')
    expect(media.mimeType).toEqual('image/png')
    expect(media.filesize).toBeGreaterThan(0)
    expect(media.url).toBeTruthy()
    expect(media.filename).toBeTruthy()
    // `imageSizes` declares thumbnail / card / tablet.
    expect(media.sizes?.thumbnail?.url).toBeTruthy()
    expect(media.sizes?.card).toBeDefined()
    expect(media.sizes?.tablet).toBeDefined()
  })

  it('defaults owner to the acting user', async () => {
    expect((media.owner as User)?.id ?? media.owner).toEqual(user.id)
  })

  it('requires alt text', async () => {
    await expect(
      // @ts-expect-error — intentionally omitting the required `alt`
      payload.create({
        collection: 'media',
        file: await imageFile(),
        data: {},
      }),
    ).rejects.toThrow()
  })

  it('requires an actual file', async () => {
    await expect(
      payload.create({ collection: 'media', data: { alt: 'no file' } }),
    ).rejects.toThrow()
  })

  it('rejects a disallowed mime type', async () => {
    await expect(
      payload.create({
        collection: 'media',
        file: textFile(),
        data: { alt: 'a text file' },
      }),
    ).rejects.toThrow()
  })

  it('accepts audio (media allows audio/*)', async () => {
    const audio = await payload.create({
      collection: 'media',
      file: audioFile(`audio-${uid()}.wav`),
      data: { alt: 'An audio clip' },
    })
    createdMedia.push(audio.id)
    expect(audio.mimeType).toContain('audio')
    // No image sizes are generated for non-images.
    expect(audio.sizes?.thumbnail?.url ?? null).toBeNull()
  })

  it('auto-creates tag documents from the tags field', async () => {
    const label = `Media Tag ${uid()}`
    const slug = label.toLowerCase().replace(/\s+/g, '-')
    createdTagSlugs.push(slug)

    const tagged = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'tagged', tags: [label] },
    })
    createdMedia.push(tagged.id)

    // The doc keeps the raw strings...
    expect(tagged.tags).toEqual([label])
    // ...and the field hook back-fills the `tags` collection.
    const tags = await payload.find({
      collection: 'tags',
      where: { slug: { equals: slug } },
      overrideAccess: true,
    })
    expect(tags.totalDocs).toEqual(1)
    expect(tags.docs[0]?.name).toEqual(label)
  })

  it('updates metadata', async () => {
    const updated = await payload.update({
      collection: 'media',
      id: media.id,
      data: { alt: 'Updated alt' },
    })
    expect(updated.alt).toEqual('Updated alt')
  })

  it('finds and reads by id', async () => {
    const list = await payload.find({
      collection: 'media',
      where: { id: { equals: media.id } },
    })
    expect(list.totalDocs).toEqual(1)

    const byId = await payload.findByID({ collection: 'media', id: media.id })
    expect(byId.id).toEqual(media.id)
  })

  it('deletes', async () => {
    const target = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'to delete' },
    })
    await payload.delete({ collection: 'media', id: target.id })

    const after = await payload.find({
      collection: 'media',
      where: { id: { equals: target.id } },
    })
    expect(after.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', createdMedia)
    await deleteTagsBySlug(payload, createdTagSlugs)
    await deleteUsers(payload, [user?.id])
  })
})

describe('MediaThumbnails Service', () => {
  let thumbnail: MediaThumbnail
  const created: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
  })

  it('uploads a thumbnail with its single image size', async () => {
    thumbnail = await payload.create({
      collection: 'media-thumbnails',
      file: await imageFile(`thumb-${uid()}.png`),
      data: { alt: 'A thumbnail', focalX: 50, focalY: 0 },
    })
    created.push(thumbnail.id)

    expect(thumbnail.url).toBeTruthy()
    expect(thumbnail.sizes?.thumbnail?.url).toBeTruthy()
    // Unlike `media`, this collection declares only the one size.
    expect(Object.keys(thumbnail.sizes ?? {})).toEqual(['thumbnail'])
  })

  it('rejects audio (image types only)', async () => {
    await expect(
      payload.create({
        collection: 'media-thumbnails',
        file: audioFile(),
        data: { alt: 'audio thumb' },
      }),
    ).rejects.toThrow()
  })

  it('deletes', async () => {
    const target = await payload.create({
      collection: 'media-thumbnails',
      file: await imageFile(),
      data: { alt: 'to delete' },
    })
    await payload.delete({ collection: 'media-thumbnails', id: target.id })
    const after = await payload.find({
      collection: 'media-thumbnails',
      where: { id: { equals: target.id } },
    })
    expect(after.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media-thumbnails', created)
  })
})
