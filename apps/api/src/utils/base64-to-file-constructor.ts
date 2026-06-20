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

// Example Usage with Payload Local API:
// const payloadFile = base64ToPayloadServerFile("data:image/gif;base64,...", "pixel.gif");
// await payload.create({
//   collection: 'media',
//   data: { alt: 'Placeholder Pixel' },
//   file: payloadFile,
// });
