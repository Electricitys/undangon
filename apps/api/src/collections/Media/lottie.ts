import { unzipSync } from 'fflate'

/**
 * Turns an uploaded animation into one canonical shape: a plain Lottie JSON
 * document with every image it needs embedded in it.
 *
 * ## Why the normalisation happens here and not in the browser
 *
 * A `.lottie` is a ZIP (`manifest.json` + `animations/*.json` + optional
 * `images/`). Unzipping it on the published page would mean shipping an inflate
 * implementation to every guest and resolving archive-internal image references
 * at play time — on a wedding invitation opened over mobile data. Doing it once,
 * at upload, means the runtime deals with exactly one format and the static route
 * only ever serves `application/json`.
 *
 * ## Why this is also the security gate
 *
 * Accepting `application/json` on `media` widens what can be stored behind a URL
 * that is **deliberately readable without a session** (`canReadMedia` — published
 * invitations are viewed logged-out, so the filename is the capability). Two
 * things follow, and both are the reason this module refuses rather than repairs:
 *
 * - **Payload trusts the client's `Content-Type` for non-images.**
 *   `generateFileData` sets `fileData.mimeType = file.mimetype` verbatim, and
 *   `file-type` cannot sniff text formats, so `checkFileRestrictions` falls back
 *   to the extension. Without a gate, a file named `x.json` declared as
 *   `text/html` would be stored and later served as HTML from the app's own
 *   origin — where the `payload-token` cookie lives, with no CSP behind it. The
 *   caller (`normalizeLottieUpload`) stores only this module's re-serialised
 *   output, under a mime type it pins itself, which closes that by construction.
 * - **Lottie can carry code.** After Effects expressions ride in the JSON as
 *   strings; the full `lottie-web` build evaluates them. The published page ships
 *   `lottie_light`, which has no evaluator — but the expressions are stripped here
 *   anyway, so the claim survives whichever build ever runs.
 */

/** What a normalised animation is stored as, whatever it arrived as. */
export const LOTTIE_MIME = 'application/json'

/** Extensions routed through this module. Anything else is not our business. */
export const LOTTIE_EXTENSIONS = ['.lottie', '.json'] as const

/**
 * Ceiling on the *normalised* document, checked after inlining.
 *
 * Vector-only animations are a few tens of KB; what balloons a Lottie is bitmap
 * layers embedded as base64. 2 MB is generous for the former and refuses the
 * kind of file that should have been a video.
 */
export const LOTTIE_MAX_BYTES = 2 * 1024 * 1024

/**
 * Ceiling on any single entry pulled out of an archive, applied by fflate's
 * `filter` so an over-large member is never decompressed at all. This is the
 * zip-bomb guard: without it a 10 KB upload can expand to gigabytes in memory
 * before any size check downstream gets a chance to run.
 */
const MAX_ENTRY_BYTES = 8 * 1024 * 1024

/** Ceiling on everything decompressed from one archive, combined. */
const MAX_ARCHIVE_BYTES = 16 * 1024 * 1024

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]

export type LottieParseResult =
  | { ok: true; data: Buffer; width: number; height: number }
  | { ok: false; error: string }

/** Whether this upload should be routed through `parseLottieUpload` at all. */
export const isLottieFilename = (name: string): boolean => {
  const lower = name.toLowerCase()
  return LOTTIE_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

const isZip = (buffer: Uint8Array): boolean =>
  ZIP_MAGIC.every((byte, index) => buffer[index] === byte)

const decode = (bytes: Uint8Array): string => Buffer.from(bytes).toString('utf8')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
}

const imageMime = (name: string): string => {
  const dot = name.lastIndexOf('.')
  return (dot === -1 ? undefined : IMAGE_MIME_BY_EXT[name.slice(dot).toLowerCase()]) ?? 'image/png'
}

/**
 * Removes After Effects expressions.
 *
 * An expression lives on the `x` key of a *property* object, always as a string.
 * The same key name is used elsewhere in the format for bezier easing handles
 * (`{ i: { x, y }, o: { x, y } }`), where it holds a number or an array of them —
 * so the value's type, not the key's name, is what distinguishes them. Deleting
 * by key name alone would flatten every easing curve in the file.
 */
const stripExpressions = (value: unknown): void => {
  if (Array.isArray(value)) {
    for (const item of value) stripExpressions(item)
    return
  }
  if (!isRecord(value)) return

  if (typeof value.x === 'string') delete value.x

  for (const key of Object.keys(value)) stripExpressions(value[key])
}

/**
 * Inlines the archive's bitmaps into the animation's own `assets`.
 *
 * A packed asset points outside itself (`u: "images/", p: "img_0.png", e: 0`).
 * An embedded one carries the bytes (`u: "", p: "data:…", e: 1`). Rewriting to
 * the second form is what lets the stored document be a single self-contained
 * file, which is the whole point of normalising here.
 *
 * A reference with no matching archive member is left alone rather than blanked:
 * the animation may resolve it some other way, and a silently emptied layer is
 * harder to diagnose than a visibly missing image.
 */
const inlineArchiveImages = (
  animation: Record<string, unknown>,
  images: Map<string, Uint8Array>,
): void => {
  if (!Array.isArray(animation.assets) || images.size === 0) return

  for (const asset of animation.assets) {
    if (!isRecord(asset)) continue
    if (typeof asset.p !== 'string' || asset.p.startsWith('data:')) continue

    const dir = typeof asset.u === 'string' ? asset.u : ''
    const bytes = images.get(`${dir}${asset.p}`) ?? images.get(asset.p)
    if (!bytes) continue

    asset.p = `data:${imageMime(asset.p)};base64,${Buffer.from(bytes).toString('base64')}`
    asset.u = ''
    asset.e = 1
  }
}

/**
 * Pulls the animation document out of a dotLottie archive.
 *
 * The manifest names the animations; `animations/<id>.json` holds each one. Only
 * the first is taken — a multi-animation archive is a pack, and picking one
 * arbitrarily is better than storing a bundle nothing can address. Archives
 * written without a usable manifest fall back to the first `animations/*.json`,
 * because enough exporters emit one for refusing to be unhelpful.
 */
const readArchive = (buffer: Uint8Array): { json: string } | { error: string } => {
  let budget = MAX_ARCHIVE_BYTES

  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(buffer, {
      filter: (file) => {
        const wanted =
          file.name === 'manifest.json' ||
          file.name.startsWith('animations/') ||
          file.name.startsWith('images/')
        if (!wanted) return false
        if (file.originalSize !== undefined && file.originalSize > MAX_ENTRY_BYTES) return false
        budget -= file.originalSize ?? 0
        return budget > 0
      },
    })
  } catch {
    return { error: 'That .lottie file could not be read as an archive.' }
  }

  const animationNames = Object.keys(entries)
    .filter((name) => name.startsWith('animations/') && name.endsWith('.json'))
    .sort()

  let chosen: string | undefined

  const manifest = entries['manifest.json']
  if (manifest) {
    try {
      const parsed: unknown = JSON.parse(decode(manifest))
      const first =
        isRecord(parsed) && Array.isArray(parsed.animations) ? parsed.animations[0] : undefined
      const id = isRecord(first) && typeof first.id === 'string' ? first.id : undefined
      if (id && entries[`animations/${id}.json`]) chosen = `animations/${id}.json`
    } catch {
      // A malformed manifest is not fatal while the animations directory is readable.
    }
  }

  chosen ??= animationNames[0]
  if (!chosen) return { error: 'That .lottie file contains no animation.' }

  const images = new Map<string, Uint8Array>()
  for (const [name, bytes] of Object.entries(entries)) {
    if (name.startsWith('images/')) images.set(name, bytes)
  }

  const animation: unknown = (() => {
    try {
      return JSON.parse(decode(entries[chosen]!))
    } catch {
      return undefined
    }
  })()

  if (!isRecord(animation)) return { error: 'That .lottie file contains no readable animation.' }

  inlineArchiveImages(animation, images)
  return { json: JSON.stringify(animation) }
}

/**
 * Normalises a `.lottie` or `.json` upload, or explains why it is not one.
 *
 * The shape check is the part that matters: `application/json` is now an accepted
 * mime type on a collection whose files are served to anonymous callers, so
 * "parses as JSON" cannot be the bar. A document has to actually look like a
 * Lottie — canvas dimensions, a frame rate, an out point and a layer list — which
 * no HTML page, credential dump or arbitrary payload does by accident.
 */
export const parseLottieUpload = (
  input: Uint8Array,
  filename: string,
): LottieParseResult => {
  const source = isZip(input) ? readArchive(input) : { json: decode(input) }
  if ('error' in source) return { ok: false, error: source.error }

  let parsed: unknown
  try {
    parsed = JSON.parse(source.json)
  } catch {
    return { ok: false, error: `${filename} is not valid JSON.` }
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'An animation file must contain a JSON object.' }
  }

  const { w, h, fr, op, layers } = parsed
  if (!positive(w) || !positive(h)) {
    return {
      ok: false,
      error: 'That file is missing its canvas size, so it is not a Lottie animation.',
    }
  }
  if (!positive(fr) || typeof op !== 'number' || !Number.isFinite(op)) {
    return {
      ok: false,
      error: 'That file is missing its frame rate or duration, so it is not a Lottie animation.',
    }
  }
  if (!Array.isArray(layers)) {
    return { ok: false, error: 'That file has no layers, so it is not a Lottie animation.' }
  }

  stripExpressions(parsed)

  const data = Buffer.from(JSON.stringify(parsed), 'utf8')
  if (data.byteLength > LOTTIE_MAX_BYTES) {
    return {
      ok: false,
      error:
        `That animation is ${Math.round(data.byteLength / 1024 / 102.4) / 10} MB once unpacked, ` +
        `over the ${LOTTIE_MAX_BYTES / 1024 / 1024} MB limit. Animations with photographic layers ` +
        `are usually the cause — export them as vectors, or use a video instead.`,
    }
  }

  return { ok: true, data, width: w, height: h }
}
