/**
 * The loading screen — an opaque overlay that covers an invitation until it is
 * readable.
 *
 * Configuration lives in `data-srg-loader-opts` on the overlay
 * (`vocabulary.ts`), the overlay's behaviour lives in one hand-authored
 * stylesheet (`loader-css.ts`), and a small script dismisses it early
 * (`runtime.ts`). `collect.ts` is what the public render path calls: it reads
 * the rendered markup and returns the CSS and script that markup needs, or
 * `null` if it needs none.
 *
 * **The overlay is markup and the reveal is CSS**, so a page whose script never
 * runs still becomes readable — the same safety property ADR 0015 protects for
 * animation, reached from the opposite direction. The table in `loader-css.ts`
 * sets the two side by side.
 */

export {
  CSS_FAILSAFE_MS,
  clampLoaderOpts,
  decodeLoaderOpts,
  DIALOG_CLASS,
  DIALOG_OPEN_ATTR,
  encodeLoaderOpts,
  LOADER_ARMED_ATTR,
  LOADER_ATTR,
  LOADER_BOUNDS,
  LOADER_DEFAULTS,
  LOADER_OPTS_ATTR,
  LOADER_PREVIEW_ATTR,
  LOADER_STATE_ATTR,
  type LoaderOpts,
} from "./vocabulary";
export { buildLoaderCss } from "./loader-css";
export { loaderScript, loaderRuntimeConfig, srgLoaderRuntime } from "./runtime";
export { collectLoaderAssets, type LoaderAssets } from "./collect";
export { collectDialogNoScript } from "./dialog-noscript";
