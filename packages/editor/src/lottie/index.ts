/**
 * The Lottie block — an uploaded vector animation, played on a published page.
 *
 * Configuration lives in `data-srg-lottie-*` attributes on the block
 * (`vocabulary.ts`), the block's layout and the poster's crossfade live in one
 * hand-authored stylesheet (`lottie-css.ts`), and one page-level script lazily
 * fetches the vendored `lottie_light` player and drives every instance
 * (`runtime.ts`). `collect.ts` is what the public render path calls: it reads the
 * rendered markup and returns the CSS and script that markup needs, or `null` if
 * it needs none.
 *
 * **The poster is markup and the motion is the script**, so a page whose script
 * never runs shows a still illustration rather than a hole — the property ADR
 * 0015 protects for animation, reached the same way ADR 0018 reaches it for the
 * loading screen. The table in `lottie-css.ts` sets the three side by side.
 *
 * The block itself is in `../plugins/Lottie`.
 */

export {
  clampLottieOpts,
  decodeLottieOpts,
  encodeLottieOpts,
  LOTTIE_ATTR,
  LOTTIE_DEFAULTS,
  LOTTIE_FIT_COVER_TOKEN,
  LOTTIE_MAX_PLAYING,
  LOTTIE_MOUNT_ATTR,
  LOTTIE_OPTS_ATTR,
  LOTTIE_OPT_KEYS,
  LOTTIE_POSTER_ATTR,
  LOTTIE_RATIO_VAR,
  LOTTIE_SPEED_BOUNDS,
  LOTTIE_SRC_ATTR,
  LOTTIE_STATE_ATTR,
  type LottieFit,
  type LottieOpts,
  type LottieTrigger,
} from "./vocabulary";
export { buildLottieCss } from "./lottie-css";
export { lottieScript, lottieRuntimeConfig, srgLottieRuntime } from "./runtime";
export { collectLottieAssets, type LottieAssets } from "./collect";
