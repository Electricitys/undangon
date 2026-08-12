import { Buffer } from 'node:buffer'

interface FileBufferResult {
  buffer: Buffer
  size: number
  mimetype: string
}

/**
 * Converts a Base64 string into a Payload CMS compatible server-side file object.
 * Useful when using payload.create() or payload.update() via the Local API.
 */
export function base64ToFileBuffer(
  base64Data: string,
  fallbackMime = 'image/jpeg',
): FileBufferResult {
  const hasPrefix = base64Data.startsWith('data:')
  const mimetype = hasPrefix ? base64Data.split(',')[0].split(':')[1].split(';')[0] : fallbackMime

  const base64Content = hasPrefix ? base64Data.split(',')[1] : base64Data

  // Convert directly to a Node.js Buffer
  const buffer = Buffer.from(base64Content, 'base64')

  return {
    buffer,
    size: buffer.length,
    mimetype,
  }
}

/**
 * File extensions for the mime types a canvas can hand us.
 *
 * `jpeg` is the fallback because it matches `base64ToFileBuffer`'s own
 * `fallbackMime` — an unprefixed payload is assumed to be JPEG in both places, and
 * the two must not disagree.
 */
const MIME_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/avif': 'avif',
}

/**
 * The extension to name a decoded data URL with.
 *
 * The **client's data-URL prefix decides the format**, so the filename has to
 * follow it rather than being hardcoded. The three canvas-thumbnail endpoints used
 * to hardcode `.jpeg`; when the editor switched to WebP that became a lie, and
 * hardcoding `.webp` instead would only have moved the lie somewhere it is harder
 * to notice.
 *
 * Note this is cosmetic on the create path — Payload re-sniffs the buffer with
 * `fileTypeFromBuffer` and rewrites the extension itself — but it is what keeps the
 * name we log, store in `alt`, and hand to `payload.update` honest.
 */
export const extForMime = (mimetype: string): string => MIME_EXT[mimetype] ?? 'jpeg'

// Example Usage with Payload Local API:
// const payloadFile = base64ToPayloadServerFile("data:image/gif;base64,...", "pixel.gif");
// await payload.create({
//   collection: 'media',
//   data: { alt: 'Placeholder Pixel' },
//   file: payloadFile,
// });
