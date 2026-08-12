import { expect, test } from "@playwright/test";

/**
 * Client-side image compression.
 *
 * This cannot be unit-tested: the whole mechanism is `createImageBitmap` plus a
 * canvas plus `toBlob("image/webp")`, none of which exists outside a browser, and
 * `apps/web` has no unit runner anyway. So it is verified through real uploads.
 *
 * Fixtures are generated **in the browser** rather than committed, with one
 * exception: a canvas cannot write an EXIF orientation tag, so the orientation case
 * needs a real file — and it earns its place, because it is the one failure the
 * server cannot repair (see that test).
 */

/**
 * Builds a PNG in the browser and brings it back to Node.
 *
 * Transferred as **base64**, not as an array of bytes: `Array.from(new Uint8Array(...))`
 * over the Playwright bridge turns a multi-megabyte image into a JS array of millions
 * of numbers and reliably exhausts the Node heap. A string costs a third more bytes
 * and none of the object overhead.
 */
const makeImage = async (
  page: import("@playwright/test").Page,
  draw: () => Promise<HTMLCanvasElement>,
): Promise<{ buffer: Buffer; size: number }> => {
  const base64 = await page.evaluate(async (fn: string) => {
    const canvas = await (new Function(`return (${fn})()`)() as Promise<HTMLCanvasElement>);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    const bytes = new Uint8Array(await blob!.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
    return btoa(binary);
  }, draw.toString());

  const buffer = Buffer.from(base64, "base64");
  return { buffer, size: buffer.byteLength };
};

type AssetRow = {
  id: number;
  url?: string;
  mimeType?: string;
  filename?: string;
  filesize?: number;
  width?: number;
  height?: number;
  alt?: string;
};

/**
 * Reads the newest `media` row back through the API rather than scraping the grid.
 *
 * Fetched from **inside the page**, not via `page.request`: Payload rejects a
 * cookie-authenticated request whose `Origin` is not on its CSRF allow-list, and
 * `page.request` sends no `Origin`. An in-page `fetch` carries both the cookie and
 * the origin, exactly like the app does.
 */
const newestAsset = async (
  page: import("@playwright/test").Page,
): Promise<AssetRow> => {
  const row = await page.evaluate(async () => {
    const res = await fetch("/api/media?limit=1&depth=0&sort=-createdAt", {
      credentials: "include",
    });
    if (!res.ok) throw new Error(`media list failed: ${res.status}`);
    const body = await res.json();
    return body.docs?.[0] ?? null;
  });
  expect(row, "expected a media row to have been created").toBeTruthy();
  return row as AssetRow;
};

test.describe("Image compression", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/media");
  });

  /*
   * NOTE on what is *not* tested here.
   *
   * The pure decision helpers (`compressibleType`, `fitWithin`, `isWorthKeeping`,
   * `fileLabel`, `readImageSize`) would ideally be table-tested directly, but
   * `apps/web` has no unit runner and they cannot be imported into a browser
   * context from a `.ts` path — Playwright's `page.evaluate` gets no module
   * resolution. They were validated against real PNG/JPEG bytes (including
   * progressive JPEG, EXIF-bearing JPEG, portrait orientation and truncated
   * buffers) with a throwaway Node probe during implementation, and every one of
   * them is exercised *behaviourally* by the tests below: the 2048 cap covers
   * `fitWithin` and `readImageSize`, the SVG and tiny-image cases cover
   * `compressibleType` and the byte floor, and the `alt` assertion covers
   * `fileLabel`. Adding vitest to `apps/web` would let them be pinned properly.
   */

  test("converts a large photo to a capped WebP", async ({ page }) => {
    // Wide enough to exercise the 2048 cap, with a noise patch so the PNG clears
    // the 100 KB floor — a fully flat 2400x1800 compresses to a few KB and would be
    // skipped, while *full* noise at that size is ~13 MB and blows the Node heap on
    // the way back across the bridge.
    const file = await makeImage(page, async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2400;
      canvas.height = 1800;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#b4784f";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const patch = ctx.createImageData(700, 700);
      for (let i = 0; i < patch.data.length; i += 4) {
        patch.data[i] = Math.random() * 256;
        patch.data[i + 1] = Math.random() * 256;
        patch.data[i + 2] = Math.random() * 256;
        patch.data[i + 3] = 255;
      }
      ctx.putImageData(patch, 200, 200);
      return canvas;
    });

    await page.setInputFiles('input[type="file"]', {
      name: "Holiday Photo.png",
      mimeType: "image/png",
      buffer: file.buffer,
    });

    await expect(page.getByText(/asset uploaded/i)).toBeVisible({ timeout: 60_000 });

    const asset = await newestAsset(page);
    expect(asset.mimeType).toBe("image/webp");
    expect(asset.filename).toMatch(/\.webp$/);
    expect(asset.filesize).toBeLessThan(file.size / 2);
    expect(Math.max(asset.width ?? 0, asset.height ?? 0)).toBeLessThanOrEqual(2048);
    // `alt` is the human stem of the original name — not `Holiday Photo.png`, and
    // not the renamed `.webp` either.
    expect(asset.alt).toBe("Holiday Photo");
  });

  /**
   * The failure the server cannot repair.
   *
   * `orientation-6.jpg` is 1000×800 *pixels* tagged "rotate 90° CW to display", so a
   * correct pipeline stores it portrait, 800×1000. Server-side `sharp().rotate()`
   * would normally handle that on its own — but if the browser re-encodes without
   * `imageOrientation: "from-image"`, it bakes the wrong rotation into the WebP
   * pixels *and* discards the tag, leaving the server nothing to correct with. The
   * photo is then permanently sideways.
   *
   * So this asserts the stored dimensions are swapped relative to the raw ones. If
   * `probeBitmapOptions` or the `imageOrientation` flag is ever dropped from
   * `compress-image.ts`, it fails.
   */
  test("respects EXIF orientation", async ({ page }) => {
    await page.setInputFiles(
      'input[type="file"]',
      "tests/e2e/fixtures/orientation-6.jpg",
    );

    await expect(page.getByText(/asset uploaded/i)).toBeVisible({ timeout: 60_000 });

    const asset = await newestAsset(page);
    // Portrait, not the 1000×800 the raw pixels are stored as.
    expect(asset.height).toBeGreaterThan(asset.width ?? 0);
  });

  test("leaves a tiny image alone", async ({ page }) => {
    // Under the 100 KB floor: an icon is not a storage problem, and lossy WebP on
    // flat colour with hard edges can come out larger with visible ringing.
    const file = await makeImage(page, async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      return canvas;
    });

    await page.setInputFiles('input[type="file"]', {
      name: "tiny.png",
      mimeType: "image/png",
      buffer: file.buffer,
    });

    await expect(page.getByText(/asset uploaded/i)).toBeVisible({ timeout: 60_000 });

    const asset = await newestAsset(page);
    expect(asset.mimeType).toBe("image/png");
  });

  test("does not rasterise an SVG", async ({ page }) => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="30" fill="crimson"/></svg>';

    await page.setInputFiles('input[type="file"]', {
      name: "mark.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(svg, "utf8"),
    });

    await expect(page.getByText(/asset uploaded/i)).toBeVisible({ timeout: 60_000 });

    const asset = await newestAsset(page);
    expect(asset.mimeType).toBe("image/svg+xml");
  });

  test("preserves transparency", async ({ page }) => {
    // The one visual regression a size assertion cannot catch: converting with a
    // flattened canvas would turn a transparent logo into a white box. Big enough
    // to clear the 100 KB floor so compression genuinely runs.
    const file = await makeImage(page, async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1200;
      const ctx = canvas.getContext("2d")!;
      // Noise in the middle to beat the 100 KB floor; the corners are never drawn,
      // so they stay fully transparent — which is what the assertion samples.
      const patch = ctx.createImageData(900, 900);
      for (let i = 0; i < patch.data.length; i += 4) {
        patch.data[i] = Math.random() * 256;
        patch.data[i + 1] = Math.random() * 256;
        patch.data[i + 2] = Math.random() * 256;
        patch.data[i + 3] = 255;
      }
      ctx.putImageData(patch, 150, 150);
      return canvas;
    });

    await page.setInputFiles('input[type="file"]', {
      name: "logo.png",
      mimeType: "image/png",
      buffer: file.buffer,
    });

    await expect(page.getByText(/asset uploaded/i)).toBeVisible({ timeout: 60_000 });

    const asset = await newestAsset(page);
    expect(asset.mimeType).toBe("image/webp");

    // Decode the stored file and sample a corner that must still be transparent.
    const cornerAlpha = await page.evaluate(async (url: string) => {
      const blob = await fetch(url, { credentials: "include" }).then((r) => r.blob());
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      return ctx.getImageData(1, 1, 1, 1).data[3];
    }, asset.url!);

    expect(cornerAlpha).toBe(0);
  });
});
