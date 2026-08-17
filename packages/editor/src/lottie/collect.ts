import { buildLottieCss } from "./lottie-css";
import { lottieScript } from "./runtime";
import { LOTTIE_ATTR } from "./vocabulary";

/**
 * The Lottie assets a rendered page needs, derived from the page itself.
 *
 * Same shape and same reason as `collectAnimationAssets`, `collectLoaderAssets`
 * and `compileTailwindFor`: whether a design uses a Lottie is only knowable from
 * the markup the headless render produced, because **nothing scans the
 * database**.
 *
 * The null return is the important property, and it is worth more here than it is
 * for the other two. A page that carries no Lottie ships no stylesheet, no
 * runtime and — because the runtime is the only thing that would ever request it
 * — no 60 KB player. Such a page publishes byte-identical to how it published
 * before this feature existed.
 *
 * `playerSrc` is a parameter rather than a constant because `packages/editor`
 * must not depend on `lottie-web`: this module is reachable from the API's server
 * graph, and the URL is a property of how `apps/web` vendors the file. Same
 * arrangement as the animation vocabulary injecting its easing curves.
 */

export type LottieAssets = {
  /** The block's rules and the poster's crossfade. */
  css: string;
  /** The `<script>` tag, to be emitted *before* the markup. */
  script: string;
};

export const collectLottieAssets = (
  html: string,
  options: { playerSrc: string },
): LottieAssets | null => {
  if (!html.includes(LOTTIE_ATTR)) return null;
  return { css: buildLottieCss(), script: lottieScript(options.playerSrc) };
};
