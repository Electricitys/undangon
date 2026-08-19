import { backdropHtml, buildFrameCss } from "./frame-css";
import {
  decodeFrameOpts,
  FRAME_COLOR_ATTR,
  FRAME_IMAGE_ATTR,
  FRAME_OPTS_ATTR,
  LAYOUT_ATTR,
} from "./vocabulary";

/**
 * The layout assets a rendered page needs, derived from the page itself.
 *
 * Same shape and same reason as `collectLoaderAssets`, `collectAnimationAssets`
 * and `compileTailwindFor`: whether a design is framed is only knowable from the
 * markup the headless render produced, because **nothing scans the database**.
 *
 * The null return is the important property. A responsive page — every page that
 * exists today — gets no stylesheet and no backdrop, and publishes
 * byte-identical to how it published before this existed.
 */

export type LayoutAssets = {
  /** The column and backdrop rules, already scoped to the frame breakpoint. */
  css: string;
  /** The backdrop element, to be emitted *before* the project markup. */
  backdrop: string;
};

/**
 * Reads one attribute off the wrapper element.
 *
 * A regex rather than a parser because this runs on the public render path and
 * the alternative is standing up a DOM for one string — the same trade
 * `collectAnimationAssets` makes. It is anchored on `LAYOUT_ATTR` so it can only
 * match within the wrapper's own tag: `[^>]*` cannot cross the `>` that ends it.
 */
const readAttr = (html: string, attr: string): string | null => {
  const pattern = new RegExp(
    `<[^>]*${LAYOUT_ATTR}="frame"[^>]*\\s${attr}="([^"]*)"`,
    "i",
  );
  return pattern.exec(html)?.[1] ?? null;
};

export const collectLayoutAssets = (html: string): LayoutAssets | null => {
  if (!html.includes(`${LAYOUT_ATTR}="frame"`)) return null;

  const opts = decodeFrameOpts(readAttr(html, FRAME_OPTS_ATTR));

  return {
    css: buildFrameCss({
      ...opts,
      color: readAttr(html, FRAME_COLOR_ATTR),
      image: readAttr(html, FRAME_IMAGE_ATTR),
    }),
    backdrop: backdropHtml(),
  };
};
