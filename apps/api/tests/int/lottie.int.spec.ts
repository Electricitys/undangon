import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Media, User } from '@/payload-types'
import {
  LOTTIE_MAX_BYTES,
  LOTTIE_MIME,
  isLottieFilename,
  parseLottieUpload,
} from '@/collections/Media/lottie'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  dotLottieFile,
  htmlAsJsonFile,
  imageFile,
  initPayload,
  lottieDocument,
  lottieJsonFile,
  readStoredFile,
  uid,
} from './helpers'

const bytes = (value: unknown): Uint8Array => Buffer.from(JSON.stringify(value), 'utf8')

/**
 * The parser half needs no Payload at all — it is pure — but it lives here
 * rather than in a unit suite because `vitest.config.mts` only collects
 * `tests/int/**​/*.int.spec.ts`, and splitting the Lottie rules across two
 * configs would be worse than one file that boots a Payload it half uses.
 */
describe('Lottie parser', () => {
  it('routes only the two extensions it owns', () => {
    expect(isLottieFilename('a.lottie')).toBe(true)
    expect(isLottieFilename('A.JSON')).toBe(true)
    expect(isLottieFilename('a.png')).toBe(false)
  })

  it('accepts a plain Lottie document and reports its canvas', () => {
    const result = parseLottieUpload(bytes(lottieDocument()), 'a.json')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.width).toBe(400)
    expect(result.height).toBe(300)
  })

  /**
   * The gate that makes `application/json` safe to accept at all. "Parses as
   * JSON" cannot be the bar when the file is served from a route that runs no
   * access check.
   */
  it('refuses JSON that is not a Lottie', () => {
    expect(parseLottieUpload(bytes({ hello: 'world' }), 'a.json')).toMatchObject({ ok: false })
    expect(parseLottieUpload(bytes([1, 2, 3]), 'a.json')).toMatchObject({ ok: false })
    // Canvas size present but no layers.
    expect(
      parseLottieUpload(bytes({ w: 10, h: 10, fr: 30, op: 60 }), 'a.json'),
    ).toMatchObject({ ok: false })
    // Layers present but no canvas — the aspect ratio depends on it.
    expect(parseLottieUpload(bytes({ fr: 30, op: 60, layers: [] }), 'a.json')).toMatchObject({
      ok: false,
    })
  })

  it('refuses anything that is not JSON', () => {
    const html = Buffer.from('<html><script>alert(1)</script></html>', 'utf8')
    expect(parseLottieUpload(html, 'evil.json')).toMatchObject({ ok: false })
  })

  /**
   * Expressions are strings the *full* `lottie-web` build evaluates. The
   * published page ships `lottie_light`, which has no evaluator — this strip is
   * the control that does not depend on which build is loaded.
   */
  it('strips expressions but leaves bezier handles alone', () => {
    const document = lottieDocument({
      layers: [
        {
          ty: 4,
          ks: {
            o: { a: 0, k: 100, x: 'thisComp.layer("x").transform.opacity' },
            p: { a: 1, k: [{ i: { x: [0.5], y: [1] }, o: { x: [0.3], y: [0] } }] },
          },
        },
      ],
    })

    const result = parseLottieUpload(bytes(document), 'a.json')
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const parsed = JSON.parse(result.data.toString('utf8'))
    expect(parsed.layers[0].ks.o.x).toBeUndefined()
    expect(parsed.layers[0].ks.o.k).toBe(100)
    // A numeric `x` is an easing handle. Deleting by key name alone would
    // flatten every curve in the file.
    expect(parsed.layers[0].ks.p.k[0].i.x).toEqual([0.5])
  })

  it('unpacks a .lottie archive and inlines its images', async () => {
    const archive = await dotLottieFile()
    const result = parseLottieUpload(archive.data, archive.name)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const parsed = JSON.parse(result.data.toString('utf8'))
    expect(parsed.w).toBe(400)
    expect(parsed.assets[0].p.startsWith('data:image/png;base64,')).toBe(true)
    expect(parsed.assets[0].u).toBe('')
    expect(parsed.assets[0].e).toBe(1)
  })

  it('refuses a zip that is not a dotLottie', async () => {
    const { zipSync, strToU8 } = await import('fflate')
    const zipped = Buffer.from(zipSync({ 'readme.txt': strToU8('hello') }))
    expect(parseLottieUpload(zipped, 'a.lottie')).toMatchObject({ ok: false })
  })

  it('refuses a document that is over the size ceiling once unpacked', () => {
    // Embedded bitmaps are what balloon a Lottie; a long base64 string is the
    // honest way to reproduce that.
    const fat = lottieDocument({
      assets: [{ id: 'i', p: `data:image/png;base64,${'A'.repeat(LOTTIE_MAX_BYTES)}`, e: 1 }],
    })
    expect(parseLottieUpload(bytes(fat), 'a.json')).toMatchObject({ ok: false })
  })
})

describe('Lottie uploads', () => {
  let payload: Payload
  let admin: User
  let member: User
  const created: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    admin = await createTestUser(payload, { prefix: 'lottie-admin', roles: ['admin'] })
    member = await createTestUser(payload, { prefix: 'lottie-user', roles: ['user'] })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'media', created)
    await deleteUsers(payload, [admin?.id, member?.id])
  })

  const upload = (file: Awaited<ReturnType<typeof dotLottieFile>>, user: User, data = {}) =>
    payload.create({
      collection: 'media',
      file,
      data: { alt: 'An animation', scope: 'platform', ...data },
      user,
    }) as Promise<Media>

  it('stores a .lottie as normalised JSON, under a pinned mime type', async () => {
    const media = await upload(await dotLottieFile(`dove-${uid()}.lottie`), admin)
    created.push(media.id)

    expect(media.mimeType).toBe(LOTTIE_MIME)
    // The extension is rewritten before `randomizeUploadFilename` sees it, so
    // the stored name is `.json` even though a `.lottie` was posted.
    expect(media.filename?.endsWith('.json')).toBe(true)
    // `deriveAnimationKind` files it, from the pinned mime type.
    expect(media.kind).toBe('animation')
    // A Lottie is not an image, so sharp never runs and there are no sizes.
    expect(media.sizes?.thumbnail?.url).toBeFalsy()

    const stored = JSON.parse((await readStoredFile(media.filename!)).toString('utf8'))
    expect(stored.w).toBe(400)
    expect(stored.assets[0].p.startsWith('data:')).toBe(true)
  })

  /**
   * The stored-XSS case in one assertion.
   *
   * Payload sets `mimeType` from the client's `Content-Type` for any non-image
   * and cannot sniff text formats, so without the parser this file would be
   * stored and served as `text/html` from the app's own origin — session cookie
   * and all, with no CSP behind it.
   */
  it('refuses HTML wearing a .json extension', async () => {
    await expect(upload(htmlAsJsonFile(), admin)).rejects.toThrow()
  })

  /**
   * Curated-only, for this first version. The condition is one line in
   * `normalizeLottieUpload`; deleting it is what opens animations to everyone.
   */
  it('refuses an animation that is not being added to the platform library', async () => {
    await expect(
      upload(lottieJsonFile(), admin, { scope: 'team' } as never),
    ).rejects.toThrow()
  })

  /**
   * The regression this file exists for.
   *
   * Gating on the submitted `scope` alone was not admin-only: field-level access
   * runs *after* `beforeOperation`, so a member posting `scope: 'platform'`
   * passed the scope check, had the field stripped a moment later, and got their
   * animation stored as an ordinary team asset. The role check is what decides.
   */
  it('refuses an animation from a non-admin, whatever scope they claim', async () => {
    await expect(upload(lottieJsonFile(), member)).rejects.toThrow()
    const leaked = await payload.find({
      collection: 'media',
      where: { kind: { equals: 'animation' }, owner: { equals: member.id } },
      overrideAccess: true,
    })
    expect(leaked.totalDocs).toBe(0)
  })

  it('leaves ordinary image uploads on their existing path', async () => {
    const media = (await payload.create({
      collection: 'media',
      file: await imageFile(),
      data: { alt: 'A pixel' },
      user: admin,
    })) as Media
    created.push(media.id)

    expect(media.mimeType).toBe('image/png')
    expect(media.kind).toBe('photo')
    expect(media.sizes?.thumbnail?.url).toBeTruthy()
  })
})
