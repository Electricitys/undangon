import { getPayload, Payload } from 'payload'
import sharp from 'sharp'
import config from '@/payload.config'
import type { User } from '@/payload-types'

/**
 * Shared helpers for the integration suite.
 *
 * Note: these tests run against the *dev* database (vitest.setup loads
 * `.env.local`), so every fixture is uniquely suffixed and cleaned up to avoid
 * colliding with real data or with a previous run.
 */

let cached: Payload | undefined

export const initPayload = async (): Promise<Payload> => {
  if (!cached) cached = await getPayload({ config: await config })
  return cached
}

/** Short random suffix so fixtures never collide across runs. */
export const uid = (): string => Math.random().toString(36).slice(2, 8)

export const createTestUser = async (
  payload: Payload,
  opts: { roles?: User['roles']; prefix?: string } = {},
): Promise<User> => {
  const username = `${opts.prefix ?? 'test'}-${uid()}`
  return payload.create({
    collection: 'users',
    data: {
      email: `${username}@example.com`,
      username,
      password: 'changeme',
      roles: opts.roles ?? ['user'],
    },
  })
}

/** Deleting a user also removes their personal team (Users.afterDelete). */
export const deleteUsers = async (payload: Payload, ids: Array<number | undefined>) => {
  for (const id of ids) {
    if (id == null) continue
    await payload.delete({ collection: 'users', id }).catch(() => undefined)
  }
}

export type CleanableCollection =
  | 'templates'
  | 'invitations'
  | 'guests'
  | 'wishes'
  | 'media'
  | 'media-thumbnails'
  | 'tags'
  | 'blocks'
  | 'block-packs'
  | 'block-usages'
  | 'keys'
  | 'teams'
  | 'plans'
  | 'subscriptions'
  | 'orders'
  | 'licenses'
  | 'template-usages'
  | 'team-join-requests'
  | 'notifications'

export const deleteDocs = async (
  payload: Payload,
  collection: CleanableCollection,
  ids: Array<number | undefined>,
) => {
  for (const id of ids) {
    if (id == null) continue
    await payload
      .delete({
        collection,
        id,
        overrideAccess: true,
        context: { allowPersonalTeamDelete: true },
      })
      .catch(() => undefined)
  }
}

export const deleteTagsBySlug = async (payload: Payload, slugs: string[]) => {
  if (!slugs.length) return
  await payload
    .delete({ collection: 'tags', where: { slug: { in: slugs } }, overrideAccess: true })
    .catch(() => undefined)
}

/**
 * Gives a team a paid plan with `seats` seats, and returns the ids to clean up.
 *
 * Needed by any spec whose fixture is a *shared team with more than one member*:
 * seats are enforced on create as well as update now, and an unseated member is
 * read-only — so a two-person team on the default single-seat plan is not a
 * neutral fixture, it is a team with one person locked out. Specs about access
 * control or media should not have to know that, hence this helper.
 */
export const grantTeamSeats = async (
  payload: Payload,
  teamId: number,
  seats: number,
): Promise<{ planId: number; subscriptionId: number }> =>
  grantTeamPlan(payload, teamId, { seats })

/**
 * Puts a team on a throwaway plan with exactly the features a spec cares about.
 *
 * **Never rely on the seeded `free` plan for an entitlement assertion.** It is
 * `isDefault`, so it is what every team without a subscription resolves to — and
 * it is also a row an operator is expected to tune. A spec that asserts "the free
 * plan refuses X" would then be testing the seed rather than the rule, and would
 * start failing the day someone raises a limit. Subscribing the fixture team to
 * its own plan makes the input explicit.
 *
 * Unspecified numeric limits default to `null` (unlimited) so a spec about guests
 * cannot fail because of an invitation cap it never mentioned.
 *
 * `kind` is derived from the target team rather than passed in, for the same
 * reason: a shared team may only hold a team plan, and a spec about media scopes
 * should not have to know that either. A shared team implies at least two seats,
 * since a one-seat team plan is refused at the schema.
 */
export const grantTeamPlan = async (
  payload: Payload,
  teamId: number,
  features: Record<string, unknown>,
): Promise<{ planId: number; subscriptionId: number }> => {
  const team = await payload.findByID({
    collection: 'teams',
    id: teamId,
    depth: 0,
    overrideAccess: true,
  })
  const shared = !team.isPersonal

  const plan = await payload.create({
    collection: 'plans',
    data: {
      slug: `plan-fixture-${uid()}`,
      name: 'Plan Fixture',
      priceCents: 1000,
      isPublic: false,
      ...(shared ? { kind: 'team' as const } : {}),
      features: {
        maxInvitations: null,
        maxTemplates: null,
        maxBlocks: null,
        storageMb: null,
        ...(shared ? { seats: 2 } : {}),
        ...features,
      },
    },
    overrideAccess: true,
  })

  const subscription = await payload.create({
    collection: 'subscriptions',
    data: { team: teamId, plan: plan.id, status: 'active' },
    overrideAccess: true,
  })

  return { planId: plan.id, subscriptionId: subscription.id }
}

export type UploadFile = { data: Buffer; mimetype: string; name: string; size: number }

const toFile = (data: Buffer, mimetype: string, name: string): UploadFile => ({
  data,
  mimetype,
  name,
  size: data.length,
})

/**
 * A real PNG, generated at 1200x900 so it exceeds every configured `imageSize`
 * (the widest is `tablet` at 1024). Payload/sharp will not enlarge a source
 * image, so a tiny fixture silently yields null sizes.
 *
 * Payload also sniffs the buffer with `file-type`, so fixtures must be genuinely
 * decodable — hand-rolled bytes get rejected as an invalid MIME type.
 */
export const imageFile = async (
  name = `pixel-${uid()}.png`,
  { width = 1200, height = 900 }: { width?: number; height?: number } = {},
): Promise<UploadFile> => {
  const data = await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 120, b: 60 } },
  })
    .png()
    .toBuffer()
  return toFile(data, 'image/png', name)
}

/**
 * A deliberately *large* PNG — random RGB noise, which PNG cannot compress, so
 * the result is roughly `width * height * 3` bytes on disk.
 *
 * `imageFile` produces a flat colour that compresses to a few kilobytes, which
 * makes it useless for testing a storage quota: a 1 MB allowance would swallow
 * hundreds of them.
 */
export const bulkyImageFile = async (
  // 800x600 of noise is ~1.4 MB — comfortably over the 1 MB quota the storage spec
  // sets, while staying cheap enough that generating it *and* the four resized
  // variants Payload derives finishes inside a normal test timeout. 1200x900 was
  // three times the bytes for no extra signal.
  name = `noise-${uid()}.png`,
  { width = 800, height = 600 }: { width?: number; height?: number } = {},
): Promise<UploadFile> => {
  const pixels = Buffer.allocUnsafe(width * height * 3)
  for (let i = 0; i < pixels.length; i += 1) pixels[i] = Math.floor(Math.random() * 256)

  const data = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .png({ compressionLevel: 0 })
    .toBuffer()
  return toFile(data, 'image/png', name)
}

/**
 * Reads an upload back off disk.
 *
 * `staticDir: 'media'` is relative, and the suite runs with `apps/api` as its cwd,
 * so this resolves the same way Payload's local storage does. Needed because the
 * metadata assertion has to inspect the **stored bytes** — the returned document
 * would happily report a mimeType and a filesize while still carrying a GPS block.
 */
export const readStoredFile = async (
  filename?: string | null,
): Promise<Buffer> => {
  if (!filename) throw new Error('readStoredFile: no filename on the document')
  const { readFile } = await import('node:fs/promises')
  const path = await import('node:path')
  return readFile(path.resolve('media', filename))
}

/**
 * A JPEG carrying the EXIF a phone camera writes — including a GPS block.
 *
 * Exists for one assertion: that camera metadata does **not** survive into the
 * stored file. Before `Media.upload.resizeOptions` was set, Payload skipped sharp
 * entirely for JPEG/PNG and stored the upload byte-for-byte, so a wedding photo's
 * GPS coordinates were served to anyone holding the invitation link. That claim now
 * appears on `/security`, which means it needs a test that fails if the control is
 * removed.
 */
export const exifImageFile = async (
  name = `exif-${uid()}.jpg`,
): Promise<UploadFile> => {
  const data = await sharp({
    create: { width: 1000, height: 800, channels: 3, background: { r: 200, g: 100, b: 60 } },
  })
    // The GPS IFD is what actually matters here — it is the section that carries a
    // doorstep-accurate location — but sharp's `Exif` type only models IFD0/IFD1/
    // ExifIFD, so it needs a cast. libvips writes the section regardless.
    .withExifMerge({
      IFD0: { Make: 'Apple', Model: 'iPhone 15 Pro' },
      GPS: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '1/1 29/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '124/1 50/1 0/1',
      },
    } as Parameters<ReturnType<typeof sharp>['withExifMerge']>[0])
    .jpeg()
    .toBuffer()
  return toFile(data, 'image/jpeg', name)
}

/**
 * An MP4 of an exact size: a real ISO-BMFF `ftyp` box, zero-padded to length.
 *
 * The header has to be genuine — Payload sniffs the buffer with `file-type` and
 * refuses anything whose declared mime type the bytes do not support, so a
 * `Buffer.alloc(n)` labelled `video/mp4` is rejected before any hook of ours
 * runs. Nothing past the box is ever parsed (video never reaches sharp), so the
 * padding is what makes the size a free parameter — which is the only property
 * the upload cap is about.
 */
export const videoFile = (bytes: number, name = `clip-${uid()}.mp4`): UploadFile => {
  const ftyp = Buffer.concat([
    Buffer.from([0, 0, 0, 0x20]), // box size: 32 bytes
    Buffer.from('ftyp', 'ascii'),
    Buffer.from('isom', 'ascii'), // major brand
    Buffer.from([0, 0, 2, 0]), // minor version
    Buffer.from('isomiso2avc1mp41', 'ascii'), // compatible brands
  ])

  const data = Buffer.alloc(Math.max(bytes, ftyp.length))
  ftyp.copy(data)
  return toFile(data, 'video/mp4', name)
}

/** Rejected by both upload collections' `mimeTypes`. */
export const textFile = (name = `note-${uid()}.txt`): UploadFile =>
  toFile(Buffer.from('not an image', 'utf8'), 'text/plain', name)

/**
 * A minimal but valid WAV (RIFF header, no samples). Accepted by `media`
 * (`audio/*`) and rejected by `media-thumbnails` (images only).
 */
export const audioFile = (name = `clip-${uid()}.wav`): UploadFile => {
  const data = Buffer.alloc(44)
  data.write('RIFF', 0)
  data.writeUInt32LE(36, 4) // chunk size = 36 + data length (0)
  data.write('WAVE', 8)
  data.write('fmt ', 12)
  data.writeUInt32LE(16, 16) // fmt chunk size
  data.writeUInt16LE(1, 20) // PCM
  data.writeUInt16LE(1, 22) // mono
  data.writeUInt32LE(8000, 24) // sample rate
  data.writeUInt32LE(8000, 28) // byte rate
  data.writeUInt16LE(1, 32) // block align
  data.writeUInt16LE(8, 34) // bits per sample
  data.write('data', 36)
  data.writeUInt32LE(0, 40) // data length
  return toFile(data, 'audio/wav', name)
}

/**
 * A minimal but structurally valid Lottie document.
 *
 * The shape check in `Media/lottie.ts` is a security gate, not a formality —
 * `application/json` is an accepted mime type on a collection whose files are
 * served to anonymous callers — so a fixture has to satisfy it honestly: canvas
 * size, frame rate, out point and a layer list.
 */
export const lottieDocument = (extra: Record<string, unknown> = {}) => ({
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 400,
  h: 300,
  nm: 'Test',
  assets: [],
  layers: [{ ty: 4, nm: 'shape', ks: {}, ip: 0, op: 60, st: 0 }],
  ...extra,
})

export const lottieJsonFile = (
  name = `anim-${uid()}.json`,
  document: Record<string, unknown> = lottieDocument(),
): UploadFile =>
  toFile(Buffer.from(JSON.stringify(document), 'utf8'), 'application/json', name)

/**
 * A dotLottie archive: `manifest.json` naming one animation, the animation
 * itself, and one packed image the parser is expected to inline.
 */
export const dotLottieFile = async (
  name = `anim-${uid()}.lottie`,
  document: Record<string, unknown> = lottieDocument({
    assets: [{ id: 'image_0', w: 4, h: 4, u: 'images/', p: 'img_0.png', e: 0 }],
  }),
): Promise<UploadFile> => {
  const { zipSync, strToU8 } = await import('fflate')
  const image = await sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 1, g: 2, b: 3 } },
  })
    .png()
    .toBuffer()

  const zipped = zipSync({
    'manifest.json': strToU8(
      JSON.stringify({ version: '1.0', animations: [{ id: 'animation_1' }] }),
    ),
    'animations/animation_1.json': strToU8(JSON.stringify(document)),
    'images/img_0.png': new Uint8Array(image),
  })

  // The mime type a browser actually reports for a `.lottie` varies by OS; the
  // parser keys off the ZIP magic bytes, never this.
  return toFile(Buffer.from(zipped), 'application/zip', name)
}

/**
 * HTML wearing a `.json` extension and declaring itself `text/html`.
 *
 * The attack `normalizeLottieUpload` exists to refuse: `file-type` cannot sniff
 * text formats, so Payload falls back to the extension and would then store the
 * file under the *client's* declared mime type — serving HTML from the app's own
 * origin, where the `payload-token` cookie lives, with no CSP behind it.
 */
export const htmlAsJsonFile = (name = `evil-${uid()}.json`): UploadFile =>
  toFile(
    Buffer.from('<html><script>alert(document.cookie)</script></html>', 'utf8'),
    'text/html',
    name,
  )
