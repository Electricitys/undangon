import { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Media, MediaThumbnail, Team, User } from '@/payload-types'
import { canReadMedia } from '@/collections/Media/access'
import { VIDEO_MAX_BYTES } from '@/collections/Media/kinds'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import sharp from 'sharp'
import {
  audioFile,
  videoFile,
  createTestUser,
  exifImageFile,
  readStoredFile,
  deleteDocs,
  deleteTagsBySlug,
  deleteUsers,
  grantTeamSeats,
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

  /**
   * The privacy control behind the claim on `/security`.
   *
   * This is not decoration. Payload only routes a file through sharp when
   * `fileHasAdjustments` is true, which needs one of `resizeOptions` /
   * `formatOptions` / `trimOptions` / `constructorOptions` set on the collection.
   * With none of them set — which was the case until this control shipped — a JPEG
   * was stored byte-for-byte with its EXIF intact, and the static file route is
   * deliberately open, so a wedding photo's GPS coordinates were served to anyone
   * holding the invitation link.
   *
   * If `resizeOptions` is ever removed from `Media.upload`, this fails — which is
   * the point, because a public page would then be promising a control that no
   * longer exists.
   */
  it('strips camera metadata from an uploaded image', async () => {
    const fixture = await exifImageFile()
    // The fixture genuinely carries EXIF, or the assertion below proves nothing.
    expect((await sharp(fixture.data).metadata()).exif).toBeTruthy()

    const uploaded = await payload.create({
      collection: 'media',
      file: fixture,
      data: { alt: 'exif bearing' },
      user,
    })
    createdMedia.push(uploaded.id)

    const stored = await readStoredFile(uploaded.filename)
    const metadata = await sharp(stored).metadata()

    expect(metadata.exif).toBeFalsy()
    // Dimensions must be untouched: this control re-encodes, it does not resize
    // anything under the 4096 guard.
    expect(metadata.width).toEqual(1000)
    expect(metadata.height).toEqual(800)
    // And the format is unchanged — `resizeOptions` deliberately does not convert,
    // which is why the PNG assertions elsewhere in this file still hold.
    expect(uploaded.mimeType).toEqual('image/jpeg')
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

  it('accepts video under the cap, and files it under kind: video', async () => {
    const video = await payload.create({
      collection: 'media',
      file: videoFile(4096, `clip-${uid()}.mp4`),
      data: { alt: 'A short clip' },
    })
    createdMedia.push(video.id)
    expect(video.mimeType).toContain('video')
    expect(video.kind).toEqual('video')
    // Nothing routes a video through sharp, so there are no derivatives.
    expect(video.sizes?.thumbnail?.url ?? null).toBeNull()
  })

  /**
   * The cap is the whole reason the kind exists: video is served from this
   * container's own disk with no CDN, so one file is streamed in full to every
   * guest who opens the invitation. See ADR 0025.
   */
  it('refuses a video over the 10 MB cap', async () => {
    await expect(
      payload.create({
        collection: 'media',
        file: videoFile(VIDEO_MAX_BYTES + 1, `too-big-${uid()}.mp4`),
        data: { alt: 'An oversized clip' },
      }),
    ).rejects.toThrow(/10 MB/)
  })

  /** The cap is per-mime, so it must not touch anything that is not a video. */
  it('leaves audio alone at a size a video could not be', async () => {
    const audio = await payload.create({
      collection: 'media',
      file: audioFile(`sized-${uid()}.wav`),
      data: { alt: 'An audio clip' },
    })
    createdMedia.push(audio.id)
    expect(audio.kind).toEqual('audio')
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

/**
 * The three asset scopes. Private vs. shared is not a stored field — it falls
 * out of *which* team an asset belongs to (personal vs. shared) — so these
 * tests assert the team plumbing as much as the access rules.
 */
describe('Media scopes and access control', () => {
  let owner: User
  let teammate: User
  let outsider: User
  let admin: User
  let sharedTeam: Team

  let privateAsset: Media
  let sharedAsset: Media
  let platformAsset: Media

  const createdMedia: number[] = []
  const createdTeams: number[] = []
  let seatFixture: { planId: number; subscriptionId: number } | undefined

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'mscope-owner' })
    teammate = await createTestUser(payload, { prefix: 'mscope-mate' })
    outsider = await createTestUser(payload, { prefix: 'mscope-out' })
    admin = await createTestUser(payload, { prefix: 'mscope-admin', roles: ['admin'] })

    sharedTeam = await payload.create({
      collection: 'teams',
      data: {
        name: `Asset Team ${uid()}`,
        owner: owner.id,
        members: [
          { member: owner.id, role: ['owner'] },
          { member: teammate.id, role: ['member'] },
        ],
      },
      overrideAccess: true,
    })
    createdTeams.push(sharedTeam.id)

    // A two-person team needs two seats, or the teammate is unseated and every
    // shared-asset write below fails on seats rather than on scope.
    seatFixture = await grantTeamSeats(payload, sharedTeam.id, 2)
  })

  it('lands an upload in the uploader personal team by default', async () => {
    privateAsset = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: `private ${uid()}` },
      user: owner,
    })
    createdMedia.push(privateAsset.id)

    const personalTeam = await ensurePersonalTeam(payload, owner.id)
    expect((privateAsset.team as Team)?.id ?? privateAsset.team).toEqual(personalTeam.id)
    expect(privateAsset.scope).toEqual('team')
    expect(privateAsset.kind).toEqual('photo')
  })

  it('derives kind from the mime type for audio', async () => {
    const clip = await payload.create({
      collection: 'media',
      file: audioFile(`scope-clip-${uid()}.wav`),
      data: { alt: 'a clip' },
      user: owner,
    })
    createdMedia.push(clip.id)
    expect(clip.kind).toEqual('audio')
  })

  it('stores an unguessable filename', async () => {
    const named = await payload.create({
      collection: 'media',
      file: await imageFile('Holiday Photo.png'),
      data: { alt: 'holiday' },
      user: owner,
    })
    createdMedia.push(named.id)

    // The readable stem survives for humans; the random token is what stops the
    // (deliberately session-free) file route from being enumerable.
    expect(named.filename).not.toEqual('Holiday Photo.png')
    expect(named.filename).toMatch(/^holiday-photo-[A-Za-z0-9_-]{8,}\.png$/)
  })

  it('hides a private upload from everyone else', async () => {
    for (const user of [teammate, outsider]) {
      const found = await payload.find({
        collection: 'media',
        where: { id: { equals: privateAsset.id } },
        overrideAccess: false,
        user,
      })
      expect(found.totalDocs).toEqual(0)
    }
  })

  it('shares an upload with teammates when it lands in a shared team', async () => {
    sharedAsset = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: `shared ${uid()}`, team: sharedTeam.id },
      user: owner,
      overrideAccess: false,
    })
    createdMedia.push(sharedAsset.id)

    const asTeammate = await payload.find({
      collection: 'media',
      where: { id: { equals: sharedAsset.id } },
      overrideAccess: false,
      user: teammate,
    })
    expect(asTeammate.totalDocs).toEqual(1)

    const asOutsider = await payload.find({
      collection: 'media',
      where: { id: { equals: sharedAsset.id } },
      overrideAccess: false,
      user: outsider,
    })
    expect(asOutsider.totalDocs).toEqual(0)
  })

  it('rejects an upload planted in a team the user does not belong to', async () => {
    await expect(
      payload.create({
        collection: 'media',
        file: await imageFile(),
        data: { alt: 'trespass', team: sharedTeam.id },
        user: outsider,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('ignores scope:platform from a non-admin', async () => {
    const sneaky = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'not really platform', scope: 'platform' },
      user: owner,
      overrideAccess: false,
    })
    createdMedia.push(sneaky.id)

    // Field-level access strips `scope` from the request rather than throwing,
    // so the default stands and the asset stays in the user's own space.
    expect(sneaky.scope).toEqual('team')
    expect(sneaky.team).toBeTruthy()
  })

  it('lets an admin publish to the platform library, visible to everyone', async () => {
    platformAsset = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: `library ${uid()}`, scope: 'platform', kind: 'illustration' },
      user: admin,
      overrideAccess: false,
    })
    createdMedia.push(platformAsset.id)

    expect(platformAsset.scope).toEqual('platform')
    // Platform assets belong to no team — otherwise they would be filed under
    // the curating admin's personal space and vanish from the library.
    expect(platformAsset.team ?? null).toBeNull()

    for (const user of [owner, teammate, outsider]) {
      const found = await payload.find({
        collection: 'media',
        where: { id: { equals: platformAsset.id } },
        overrideAccess: false,
        user,
      })
      expect(found.totalDocs).toEqual(1)
    }
  })

  it('blocks a plain user from editing or deleting a library asset', async () => {
    await expect(
      payload.update({
        collection: 'media',
        id: platformAsset.id,
        data: { alt: 'hijacked' },
        overrideAccess: false,
        user: outsider,
      }),
    ).rejects.toThrow()

    await expect(
      payload.delete({
        collection: 'media',
        id: platformAsset.id,
        overrideAccess: false,
        user: outsider,
      }),
    ).rejects.toThrow()
  })

  it('lets a teammate delete a shared asset', async () => {
    const disposable = await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'team scratch', team: sharedTeam.id },
      user: owner,
      overrideAccess: false,
    })

    await payload.delete({
      collection: 'media',
      id: disposable.id,
      overrideAccess: false,
      user: teammate,
    })

    const after = await payload.find({
      collection: 'media',
      where: { id: { equals: disposable.id } },
      overrideAccess: true,
    })
    expect(after.totalDocs).toEqual(0)
  })

  it('blocks anonymous document reads', async () => {
    await expect(
      payload.find({
        collection: 'media',
        where: { id: { equals: privateAsset.id } },
        overrideAccess: false,
      }),
    ).rejects.toThrow(/Forbidden|not allowed/i)
  })

  it('serves file bytes without a session', async () => {
    // Payload runs collection read access on the static-file route too
    // (uploads/endpoints/getFile -> checkFileAccess), passing
    // `isReadingStaticFile`. Published invitations are viewed logged-out, so
    // this branch must not require a user — otherwise every image on every
    // public page 403s. Asserted directly because the Local API never sets the
    // flag; only the REST file route does.
    const anonymous = { req: { user: null } as unknown as PayloadRequest }
    expect(await canReadMedia({ ...anonymous, isReadingStaticFile: true } as never)).toBe(true)
    await expect(canReadMedia({ ...anonymous } as never)).resolves.toBe(false)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', createdMedia)
    await deleteDocs(payload, 'subscriptions', [seatFixture?.subscriptionId])
    await deleteDocs(payload, 'teams', createdTeams)
    await deleteDocs(payload, 'plans', [seatFixture?.planId])
    await deleteUsers(payload, [owner?.id, teammate?.id, outsider?.id, admin?.id])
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
