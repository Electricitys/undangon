/**
 * Rasterises a still frame of a Lottie animation, in the uploader's browser.
 *
 * ## Why a poster exists at all
 *
 * A published invitation is server-rendered markup injected with
 * `dangerouslySetInnerHTML` — there is no React bundle — and a Lottie needs a
 * 46 KB third-party player fetched over the network. ADR 0015's rule is that
 * nothing may be hidden behind something that can fail, because the failure mode
 * is a blank wedding invitation discovered after publishing. The poster is how
 * this block keeps that promise: it is an ordinary `<img>` in the markup, and the
 * runtime only ever *replaces* it. Script blocked, player 404, slow connection —
 * the guest sees the artwork.
 *
 * It is also the only picture an animation row has. A Lottie is JSON, so Payload
 * generates no `sizes` for it and the asset library's tile would otherwise be
 * rendering `<img src="….json">`.
 *
 * ## Why it is captured *after* upload, from the stored URL
 *
 * A `.lottie` is a ZIP; the browser would need an inflate implementation to read
 * one. Capturing from the normalised document the API stored avoids that
 * entirely — and it guarantees the still is a frame of exactly the file that will
 * be played, rather than of a source the server may have rewritten.
 *
 * ## Why the midpoint frame
 *
 * Frame 0 of a Lottie is blank far more often than not: most exports build the
 * artwork up from nothing. The midpoint is where a typical animation is fully
 * drawn, and it is a defensible default for a curation UI where the alternative
 * is asking an admin to scrub for a frame on every upload.
 *
 * ## Why the canvas renderer
 *
 * `lottie_light` renders SVG, which is what the published page wants and what
 * stays crisp at any DPR — but serialising an SVG back into a bitmap means an
 * `XMLSerializer` round-trip through a data URI. `lottie_light_canvas` is a
 * separate entry point of the same package that draws straight onto a canvas
 * `toBlob` can read. Both are npm imports here; only the SVG build is vendored
 * into `public/` for guests.
 */

/** Long edge of the captured still. It sits *under* a vector animation. */
const POSTER_MAX_EDGE = 800;

/** A stalled or pathological file must not hold up the upload. */
const CAPTURE_TIMEOUT_MS = 8000;

/** The slice of lottie-web's animation this module drives. */
type CaptureAnimation = {
  destroy(): void;
  goToAndStop(value: number, isFrame: boolean): void;
  addEventListener(event: string, fn: () => void): void;
  totalFrames: number;
};

export type LottiePoster = {
  file: File;
  width: number;
  height: number;
};

const fit = (w: number, h: number): { width: number; height: number } => {
  const scale = Math.min(1, POSTER_MAX_EDGE / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
};

/**
 * Returns `null` for every failure, and never throws.
 *
 * A missing poster is a degraded animation block, not a broken upload: the
 * asset is already stored and usable by the time this runs. Failing the upload
 * over a still frame would be the wrong trade.
 */
export const captureLottiePoster = async (
  jsonUrl: string,
  name: string,
): Promise<LottiePoster | null> => {
  if (typeof window === "undefined" || typeof document === "undefined") return null;

  let container: HTMLDivElement | null = null;
  let anim: CaptureAnimation | null = null;

  try {
    const res = await fetch(jsonUrl);
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!data || typeof data !== "object") return null;

    const { w, h } = data as { w?: unknown; h?: unknown };
    if (typeof w !== "number" || typeof h !== "number" || !w || !h) return null;
    const size = fit(w, h);

    const { default: lottie } = await import("lottie-web/build/player/lottie_light_canvas");

    container = document.createElement("div");
    // Off-screen rather than `display: none`: a hidden container has no layout,
    // and the canvas renderer sizes itself from the container's box.
    container.style.cssText =
      `position:fixed;left:-99999px;top:0;pointer-events:none;` +
      `width:${size.width}px;height:${size.height}px`;
    document.body.appendChild(container);

    const player = lottie.loadAnimation({
      container,
      renderer: "canvas",
      loop: false,
      autoplay: false,
      animationData: data,
    }) as unknown as CaptureAnimation;
    anim = player;

    const ready = await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), CAPTURE_TIMEOUT_MS);
      player.addEventListener("DOMLoaded", () => {
        window.clearTimeout(timer);
        resolve(true);
      });
    });
    if (!ready) return null;

    // The midpoint frame — see the note above on why frame 0 will not do.
    player.goToAndStop(Math.max(0, Math.floor((player.totalFrames || 0) / 2)), true);

    const canvas = container.querySelector("canvas");
    if (!canvas) return null;

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", 0.9);
    });
    if (!blob) return null;

    return {
      file: new File([blob], `${name}-poster.webp`, { type: "image/webp" }),
      width: size.width,
      height: size.height,
    };
  } catch {
    return null;
  } finally {
    anim?.destroy();
    container?.remove();
  }
};
