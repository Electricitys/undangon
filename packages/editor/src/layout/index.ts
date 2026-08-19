/**
 * The layout mode — whether a design behaves as a website that stretches, or as
 * a phone screen held in a centred column with a backdrop behind it.
 *
 * The mode and its options live on the GrapesJS **wrapper**, as attributes
 * (`vocabulary.ts` explains why, and why not a project key). `frame-css.ts`
 * builds the published stylesheet, `frame-canvas-css.ts` is the canvas variant
 * that rides on `canvasCss`, and `collect.ts` is what the public render path
 * calls: it reads the rendered markup and returns the CSS and the backdrop that
 * markup needs, or `null` if the page is responsive — which is every page that
 * existed before this feature.
 */

export {
  clampFrameOpts,
  decodeFrameOpts,
  encodeFrameOpts,
  DEFAULT_BACKDROP_COLOR,
  FRAME_BOUNDS,
  FRAME_BREAKPOINT_PX,
  FRAME_COLOR_ATTR,
  FRAME_DEFAULTS,
  FRAME_IMAGE_ATTR,
  FRAME_OPTS_ATTR,
  LAYOUT_ATTR,
  LAYOUT_MODES,
  safeColor,
  safeUrl,
  type FrameOpts,
  type LayoutMode,
} from "./vocabulary";
export { BACKDROP_CLASS, backdropHtml, buildFrameCss, type FrameStyle } from "./frame-css";
export { FRAME_CANVAS_CSS } from "./frame-canvas-css";
export { collectLayoutAssets, type LayoutAssets } from "./collect";
