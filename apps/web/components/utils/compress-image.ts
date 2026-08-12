/**
 * Convert a JPEG or PNG to WebP, capped on the long edge, before it is uploaded.
 *
 * ## Why this is client-side
 *
 * A phone photo is 12 MP and 3–5 MB, and the **original** is what gets embedded in
 * the GrapesJS canvas and served on every published invitation — so its full
 * 4000 px is shipped to every guest who opens the page. Doing this in the browser
 * saves the upload itself (mobile connections, a Next proxy hop), the stored bytes,
 * the three server-side derivatives that inherit from it, and every subsequent page
 * view. The server-side half of the story is `Media.upload.resizeOptions`, which is
 * what makes metadata stripping a guarantee rather than a browser-dependent side
 * effect.
 *
 * Most of the saving is the **resize**, not the format: WebP alone buys ~25–35% on
 * a phone JPEG, while dropping 4000 px to 2048 removes 74% of the pixels before the
 * encoder even runs.
 *
 * ## The contract
 *
 * **This never throws, and never returns a file you cannot upload.** Every failure
 * path returns the untouched original with a `reason`. Compression is an
 * optimisation; it must not be able to break an upload, and a caller should be able
 * to treat `result.file` as "the thing to send" without checking anything.
 *
 * No dependency: `browser-image-compression` wraps this same sequence plus a
 * binary-search-to-target-size loop that re-encodes 3–6 times, which on a
 * mid-range Android is the opposite of what we want.
 */

const WEBP_MIME = "image/webp";

/** Long-edge cap for a customer upload. */
export const UPLOAD_MAX_EDGE = 2048;

/**
 * Long-edge cap for the admin platform library.
 *
 * Higher because that content is curated art, uploaded from a desktop, reused
 * across many invitations, and may legitimately be a wide background — and it is
 * the one surface where a designer would notice the sRGB clipping below.
 */
export const PLATFORM_MAX_EDGE = 2560;

/**
 * Ceiling on what actually gets uploaded, enforced against the *compressed* size.
 *
 * Lives here rather than in the dropzone so it binds programmatic callers too, and
 * so the number that matters (post-compression) is the one being checked.
 */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Dropzone input ceiling — see `asset-upload-zone.tsx`. */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;

/** Audio is never compressed, so it keeps the original limit. */
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

/**
 * Beyond this we do not even try: a 100 MP scan is passed through rather than
 * risking the tab on a low-memory device.
 */
const MAX_PIXELS = 40_000_000;

/** Below this, compression is not worth attempting — see `isWorthKeeping`. */
const DEFAULT_MIN_BYTES = 100 * 1024;

const DEFAULT_QUALITY = 0.82;
const DEFAULT_MIN_SAVINGS = 0.1;

export type CompressSkipReason =
  /** Not JPEG/PNG: gif, svg, webp, avif, heic, audio. Passed through untouched. */
  | "unsupported-type"
  /** Under the byte floor; an icon-sized file is not a storage problem. */
  | "too-small"
  /** Refused on pixel count, to protect memory. */
  | "too-many-pixels"
  /** This browser cannot encode WebP. */
  | "no-webp-encoder"
  /** `createImageBitmap` ignores its options bag, so EXIF handling is unsafe. */
  | "no-bitmap-options"
  | "decode-failed"
  | "encode-failed"
  /** The never-make-it-worse rule fired. */
  | "not-smaller";

export type CompressImageResult = {
  /** Always uploadable: the WebP when we won, the untouched original otherwise. */
  file: File;
  compressed: boolean;
  reason?: CompressSkipReason;
  originalBytes: number;
  bytes: number;
  /** Final pixel dimensions. Only set when `compressed`. */
  width?: number;
  height?: number;
};

export type CompressImageOptions = {
  maxEdge?: number;
  quality?: number;
  minSavings?: number;
  minBytes?: number;
};

/* -------------------------------------------------------------------------- */
/* Pure helpers — exported so the decision logic is testable without a DOM.   */
/* -------------------------------------------------------------------------- */

/**
 * What we are willing to re-encode. An **allowlist**, deliberately, so an unknown
 * future format defaults to "leave it alone" rather than to "rasterise it".
 *
 * - **GIF** is excluded because a canvas gives you one frame; converting would
 *   silently kill the animation.
 * - **SVG** is excluded because rasterising a vector is destructive and
 *   irreversible — and sharp skips it server-side for the same reason.
 * - **WebP/AVIF** are already efficient; a re-encode would be pure quality loss.
 */
export const compressibleType = (type: string): boolean =>
  type === "image/jpeg" || type === "image/png";

/** Scales `width`×`height` down so the longest edge is at most `maxEdge`. */
export const fitWithin = (
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number; resized: boolean } => {
  const longest = Math.max(width, height);
  if (longest <= maxEdge || longest === 0) {
    return { width, height, resized: false };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
};

/**
 * The never-make-it-worse rule: keep the candidate only if it is at least
 * `minSavings` smaller.
 *
 * The threshold is 10% rather than 0% because a re-encode is not free even when
 * the byte count drops — it costs a generation of quality and it discards the
 * original's EXIF and ICC data. Paying that for a 3% saving is a bad trade, and
 * the 0–10% band is exactly what we want to leave alone: already-optimised JPEGs
 * from a designer's export pipeline, and small flat-colour PNGs. A real phone
 * photo resized to 2048 lands 80–95% smaller, nowhere near the boundary.
 */
export const isWorthKeeping = (
  originalBytes: number,
  candidateBytes: number,
  minSavings: number,
): boolean => candidateBytes <= originalBytes * (1 - minSavings);

/**
 * The human label for an upload, i.e. the filename without its extension.
 *
 * Used for `alt`, which is `required` server-side and is what the asset library's
 * search box filters on — so it must read `IMG_4821`, not `IMG_4821.webp`, and it
 * must never come back empty.
 */
export const fileLabel = (name: string): string => {
  const stem = name.replace(/\.[^./\\]+$/, "").trim();
  return stem || name.trim() || "Untitled";
};

/**
 * Reads pixel dimensions out of a PNG or JPEG header without decoding the image.
 *
 * This exists so `createImageBitmap` can be given `resizeWidth`/`resizeHeight` and
 * let the **decoder** downsample: it produces a ~2048 px surface directly instead
 * of materialising 4000×3000 RGBA (~48 MB) and then shrinking it. That difference
 * is what makes a ten-photo batch survive on a 2 GB Android device.
 *
 * Returns `null` for anything unrecognised or truncated, which simply costs us the
 * resize hint — never correctness.
 */
export const readImageSize = (
  buffer: ArrayBuffer,
): { width: number; height: number } | null => {
  const view = new DataView(buffer);
  const len = view.byteLength;

  // PNG: 8-byte signature, then the IHDR chunk carries width/height as big-endian
  // uint32 at fixed offsets 16 and 20.
  if (
    len >= 24 &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a
  ) {
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return width && height ? { width, height } : null;
  }

  // JPEG: walk the segment chain looking for a Start-Of-Frame marker.
  if (len >= 4 && view.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 3 < len) {
      if (view.getUint8(offset) !== 0xff) {
        offset += 1; // resync past padding
        continue;
      }
      const marker = view.getUint8(offset + 1);

      // Standalone markers carry no length payload.
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break; // EOI / start of scan

      const segmentLength = view.getUint16(offset + 2);
      if (segmentLength < 2) return null;

      // SOF0-SOF15 are 0xC0-0xCF **except** 0xC4 (DHT), 0xC8 (JPG) and 0xCC (DAC),
      // which live in the same range but are not frame headers. Getting this
      // exclusion wrong reads a Huffman table as image dimensions.
      const isSOF =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;

      if (isSOF) {
        if (offset + 9 > len) return null;
        const height = view.getUint16(offset + 5);
        const width = view.getUint16(offset + 7);
        return width && height ? { width, height } : null;
      }

      offset += 2 + segmentLength;
    }
  }

  return null;
};

/* -------------------------------------------------------------------------- */
/* Capability probes — cached, because both cost a canvas or a decode.        */
/* -------------------------------------------------------------------------- */

let webpEncodeSupported: boolean | undefined;

const canEncodeWebp = (): boolean => {
  if (webpEncodeSupported === undefined) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      webpEncodeSupported = canvas
        .toDataURL(WEBP_MIME)
        .startsWith(`data:${WEBP_MIME}`);
    } catch {
      webpEncodeSupported = false;
    }
  }
  return webpEncodeSupported;
};

let bitmapOptionsSupported: Promise<boolean> | undefined;

/**
 * Does `createImageBitmap` honour its **options bag**?
 *
 * This guards the single worst failure mode in the whole feature. EXIF orientation
 * is handled by `imageOrientation: "from-image"`, and the hazard is not that the
 * option is missing — it is that older Safari accepts the options object and
 * **silently ignores it**, which draws an iPhone photo sideways. A sideways wedding
 * photo is a far worse outcome than an uncompressed one.
 *
 * There is no direct feature test for `imageOrientation`, so probe its sibling
 * `resizeWidth` on a 2×2 image: if resizing is honoured, the bag is honoured.
 */
const probeBitmapOptions = (): Promise<boolean> => {
  bitmapOptionsSupported ??= (async () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) return false;

      const bitmap = await createImageBitmap(blob, {
        resizeWidth: 1,
        resizeHeight: 1,
      });
      const honoured = bitmap.width === 1 && bitmap.height === 1;
      bitmap.close();
      return honoured;
    } catch {
      return false;
    }
  })();
  return bitmapOptionsSupported;
};

/** Test seam: drops the cached probes. Never called in application code. */
export const __resetCompressProbes = (): void => {
  webpEncodeSupported = undefined;
  bitmapOptionsSupported = undefined;
};

/* -------------------------------------------------------------------------- */

export async function compressImageForUpload(
  file: File,
  options: CompressImageOptions = {},
): Promise<CompressImageResult> {
  const {
    maxEdge = UPLOAD_MAX_EDGE,
    quality = DEFAULT_QUALITY,
    minSavings = DEFAULT_MIN_SAVINGS,
    minBytes = DEFAULT_MIN_BYTES,
  } = options;

  /**
   * Bail out with the original.
   *
   * Note this closes over the **untouched** `file`, which is what guarantees that a
   * successful resize followed by a failed savings check falls back to the original
   * at full resolution — never to a downscaled-but-larger file. "The resize
   * succeeded, so keep the resize" is the intuitive-and-wrong refactor.
   */
  const keep = (reason?: CompressSkipReason): CompressImageResult => ({
    file,
    compressed: false,
    reason,
    originalBytes: file.size,
    bytes: file.size,
  });

  if (!compressibleType(file.type)) return keep("unsupported-type");

  // An icon or sticker is not a storage problem, and lossy WebP on a 20-colour PNG
  // often comes out *larger* with ringing on the hard edges. `media.kind` has
  // `icon`/`shape`/`sticker` as first-class kinds, so these are real uploads.
  if (file.size < minBytes) return keep("too-small");

  if (typeof createImageBitmap !== "function") return keep("no-bitmap-options");
  if (!canEncodeWebp()) return keep("no-webp-encoder");
  if (!(await probeBitmapOptions())) return keep("no-bitmap-options");

  let bitmap: ImageBitmap | undefined;

  try {
    // The scale factor is orientation-invariant: an EXIF rotation swaps which
    // dimension is longest, not the longest edge itself. So it is safe to compute
    // from the raw header dimensions even though the decode below may rotate.
    const header = await file
      .slice(0, 64 * 1024)
      .arrayBuffer()
      .then(readImageSize)
      .catch(() => null);

    const scale = header
      ? Math.min(1, maxEdge / Math.max(header.width, header.height))
      : 1;

    bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
      ...(header && scale < 1
        ? {
            resizeWidth: Math.max(1, Math.round(header.width * scale)),
            resizeHeight: Math.max(1, Math.round(header.height * scale)),
            resizeQuality: "high" as const,
          }
        : {}),
    });

    if (bitmap.width * bitmap.height > MAX_PIXELS) return keep("too-many-pixels");

    // Recomputed from the *actual* bitmap rather than the header — this is what
    // absorbs an EXIF rotation having swapped the axes, and is a no-op when it
    // did not.
    const target = fitWithin(bitmap.width, bitmap.height, maxEdge);

    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    // Three things deliberately NOT done here, each the standard
    // JPEG-conversion habit that would destroy transparency: no
    // `{ alpha: false }`, no background `fillRect`, no flattening. WebP carries an
    // alpha channel, and painting white is what turns a transparent PNG logo into
    // a white box on a coloured invitation section.
    const context = canvas.getContext("2d");
    if (!context) return keep("encode-failed");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, target.width, target.height);

    // Release the decoded surface before encoding, not after — peak memory is the
    // whole reason a ten-file batch survives.
    bitmap.close();
    bitmap = undefined;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, WEBP_MIME, quality),
    );

    canvas.width = 0;
    canvas.height = 0;

    // A browser that cannot encode the requested type does **not** error — it
    // silently hands back a PNG, and a PNG re-encode of a photo can be several
    // times the JPEG we started from. Check what we got; do not trust what we
    // asked for.
    if (!blob || blob.type !== WEBP_MIME) return keep("encode-failed");
    if (!isWorthKeeping(file.size, blob.size, minSavings)) return keep("not-smaller");

    return {
      file: new File([blob], `${fileLabel(file.name)}.webp`, {
        type: WEBP_MIME,
        lastModified: file.lastModified,
      }),
      compressed: true,
      originalBytes: file.size,
      bytes: blob.size,
      width: target.width,
      height: target.height,
    };
  } catch {
    return keep("decode-failed");
  } finally {
    bitmap?.close();
  }
}
