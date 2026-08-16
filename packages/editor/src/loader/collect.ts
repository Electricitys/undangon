import { buildLoaderCss } from "./loader-css";
import { loaderScript } from "./runtime";
import { LOADER_ATTR } from "./vocabulary";

/**
 * The loading-screen assets a rendered page needs, derived from the page itself.
 *
 * Same shape and same reason as `collectAnimationAssets` and `compileTailwindFor`:
 * whether a design has a loading screen is only knowable from the markup the
 * headless render produced, because **nothing scans the database**.
 *
 * The null return is the important property. A page with no loading screen gets
 * no stylesheet and no script, and publishes byte-identical to how it published
 * before this existed — which is what makes the feature free for every
 * invitation that does not use one.
 */

export type LoaderAssets = {
  /** The overlay's rules and the no-JS failsafe keyframe. */
  css: string;
  /** The `<script>` tag, to be emitted *before* the markup. */
  script: string;
};

export const collectLoaderAssets = (html: string): LoaderAssets | null => {
  if (!html.includes(LOADER_ATTR)) return null;
  return { css: buildLoaderCss(), script: loaderScript() };
};
