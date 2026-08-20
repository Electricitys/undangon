/**
 * The loading screen's storage format and its bounds.
 *
 * ## Why the config is an attribute
 *
 * The same reason animation's is (ADR 0015): `data` is closed at the top level —
 * `TemplateDataSchema`, `BlockFragmentSchema` and `PROJECT_KEYS` all set
 * `additionalProperties: false`, and the zod save schemas strip unknown keys
 * *silently*, returning 200. A new top-level project key would vanish on save
 * with no error. Attributes are open, already serialize, and survive
 * `serializeBlock`.
 *
 * It also means `collect.ts` can find the whole configuration by scanning the
 * rendered markup, exactly as `collectAnimationAssets` and `compileTailwindFor`
 * do. Nothing scans the database.
 */

/** Marks the overlay. Its presence in the markup is what triggers the feature. */
export const LOADER_ATTR = "data-srg-loader";

/** `min:800,fade:400,timeout:8000` — only non-defaults are written. */
export const LOADER_OPTS_ATTR = "data-srg-loader-opts";

/**
 * Runtime-only, never in the model.
 *
 * - `state="done"` is what dismisses the overlay.
 * - `armed` says a runtime is alive and has taken ownership, which **disarms the
 *   CSS failsafe**. See `loader-css.ts` — this is the whole safety design.
 */
export const LOADER_STATE_ATTR = "data-srg-loader-state";
export const LOADER_ARMED_ATTR = "data-srg-loader-armed";

/**
 * Canvas-only, and **never written through the model**.
 *
 * `LoadingScreen/preview-plugin.ts` stamps it straight onto the DOM element when
 * a designer switches the overlay preview on, and `loader-canvas-css.ts` is the
 * only stylesheet that reads it. It is declared here beside the other markers
 * for the same reason `DIALOG_CLASS` is: one file names the vocabulary, and a
 * grep for the string finds the definition rather than three copies.
 */
export const LOADER_PREVIEW_ATTR = "data-srg-loader-preview";

/**
 * The cover contract the animation runtime already speaks.
 *
 * `runtime.ts`'s gate is `COVER = ".srg-dialog"` plus `[data-open="true"]`, and
 * it watches `data-open` subtree-wide with a `MutationObserver`. A loading screen
 * is the same *kind* of thing as a cover — a full-screen overlay that hides the
 * page until something dismisses it — so carrying the same class and attribute
 * makes the gate cover it with **no change to the serialized animation runtime
 * at all**: `load`-triggered animations do not burn behind the splash, and they
 * are released the moment it lifts.
 *
 * This is a contract, not a coincidence. Renaming `.srg-dialog` breaks the cover
 * block, this block, and the animation gate together.
 */
export const DIALOG_CLASS = "srg-dialog";
export const DIALOG_OPEN_ATTR = "data-open";

export type LoaderOpts = {
  /** Floor, ms. Stops the splash flickering on a warm cache. */
  min: number;
  /** Fade-out duration, ms. */
  fade: number;
  /** Ceiling, ms. A stalled CDN font must never trap a guest. */
  timeout: number;
};

export const LOADER_DEFAULTS: LoaderOpts = {
  min: 800,
  fade: 400,
  timeout: 8000,
};

/**
 * Bounds, applied wherever a number enters — the trait, the decoder, or a
 * hand-edited attribute.
 */
export const LOADER_BOUNDS: Record<keyof LoaderOpts, [number, number]> = {
  min: [0, 5000],
  fade: [0, 2000],
  timeout: [1000, 12_000],
};

/**
 * How long the runtime may outlive the slowest legal `timeout` before the CSS
 * gives up on it. Wide enough that a runtime which is merely *late* — a busy
 * main thread, a long font wait — is never overtaken.
 */
const FAILSAFE_HEADROOM_MS = 3000;

/**
 * The CSS-only failsafe delay, in ms.
 *
 * Deliberately a constant rather than a trait: it is not a design choice, it is
 * the answer to "what if no JavaScript ever runs".
 *
 * **Derived, not written down.** It has to sit strictly above every legal
 * `timeout`, because a CSS reveal that fired while the runtime still thought it
 * was loading would make the splash vanish mid-load on exactly the slow
 * connection it exists for. Deriving it means raising the `timeout` ceiling
 * cannot silently invert the two — the first version of this file wrote both
 * numbers by hand and set them equal.
 */
export const CSS_FAILSAFE_MS = LOADER_BOUNDS.timeout[1] + FAILSAFE_HEADROOM_MS;

const clampTo = (key: keyof LoaderOpts, value: unknown): number => {
  const [min, max] = LOADER_BOUNDS[key];
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return LOADER_DEFAULTS[key];
  return Math.min(max, Math.max(min, parsed));
};

export const clampLoaderOpts = (opts: Partial<LoaderOpts>): LoaderOpts => ({
  min: clampTo("min", opts.min ?? LOADER_DEFAULTS.min),
  fade: clampTo("fade", opts.fade ?? LOADER_DEFAULTS.fade),
  timeout: clampTo("timeout", opts.timeout ?? LOADER_DEFAULTS.timeout),
});

/**
 * `{ min: 800, fade: 200 }` → `"fade:200"`.
 *
 * Only non-defaults are written, so the common case stores nothing at all and
 * the attribute stays absent — the same economy as `encodeOpts` in the animation
 * vocabulary. An empty result means "all defaults".
 */
export const encodeLoaderOpts = (opts: Partial<LoaderOpts>): string => {
  const full = clampLoaderOpts(opts);
  const parts: string[] = [];
  for (const key of ["min", "fade", "timeout"] as const) {
    if (full[key] !== LOADER_DEFAULTS[key]) parts.push(`${key}:${full[key]}`);
  }
  return parts.join(",");
};

/**
 * `"fade:200,timeout:99999"` → `{ min: 800, fade: 200, timeout: 15000 }`.
 *
 * Never throws and never returns a partial: an unparseable, truncated or
 * hand-mangled attribute yields the defaults for whatever it failed to express.
 * This runs on the published render path, where a malformed attribute must
 * degrade to a working page rather than a 500.
 */
export const decodeLoaderOpts = (encoded: string | null | undefined): LoaderOpts => {
  const out: Partial<LoaderOpts> = {};
  if (encoded) {
    for (const pair of encoded.split(",")) {
      const [key, value] = pair.split(":");
      const name = key?.trim() as keyof LoaderOpts | undefined;
      if (!name || !(name in LOADER_DEFAULTS)) continue;
      /**
       * A truncated pair — `"fade:"` or `"fade"` — means *not specified*, not
       * zero. `Number("")` is `0`, which is finite and inside the bounds, so
       * without this guard a half-written attribute silently reconfigured the
       * overlay instead of falling back.
       */
      const raw = value?.trim();
      if (!raw) continue;
      out[name] = Number(raw);
    }
  }
  return clampLoaderOpts(out);
};
