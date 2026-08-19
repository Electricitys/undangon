import {
  DEFAULT_BACKDROP_COLOR,
  FRAME_BREAKPOINT_PX,
  LAYOUT_ATTR,
  safeColor,
  safeUrl,
  type FrameOpts,
} from "./vocabulary";

/**
 * The mobile-frame stylesheet, built for one page's options.
 *
 * ## The whole thing is behind one media query
 *
 * Below `FRAME_BREAKPOINT_PX` this file emits nothing that applies, so a framed
 * page on a phone is byte-identical to a responsive one. That is not an
 * optimisation — it is the safety property. The rules below turn the design into
 * a nested scroll port, and doing that on the device the artefact is actually
 * opened on would change `dvh` behaviour, URL-bar retraction, and every snap
 * deck, in exchange for nothing a phone user could see.
 *
 * ## `contain: paint` is the load-bearing declaration
 *
 * The cover block and the loading screen are both `position: fixed; inset: 0`
 * (`loader/loader-css.ts`, and see the note in `animation/runtime.ts` about the
 * cover covering the viewport). Without a containing block, a framed page on a
 * laptop would show a 430px column of invitation with a cover spread across the
 * entire screen behind it — precisely the broken look this feature exists to
 * prevent. `contain: paint` makes the column the containing block for fixed
 * descendants *and* clips them to its rounded box, in one declaration.
 *
 * It is also why the backdrop is a **sibling** and not a `::before`: a
 * pseudo-element of a `contain: paint` box is clipped to that box, so a backdrop
 * drawn there would be invisible by construction.
 *
 * ## Snap decks survive unchanged
 *
 * They size themselves with `h-dvh` / `min-h-dvh` (`plugins/ScrollSnap/
 * classes.ts`), and the column is exactly `100dvh` tall — so `100dvh` inside it
 * still resolves to the height of the thing it is inside. Nothing about a deck
 * has to know the frame exists.
 */

/** The backdrop element, and the hook every rule below is written against. */
export const BACKDROP_CLASS = "srg-frame-backdrop";

/** `aria-hidden` because it is scenery: a screen reader has nothing to say about it. */
export const backdropHtml = (): string =>
  `<div class="${BACKDROP_CLASS}" aria-hidden="true"></div>`;

export type FrameStyle = FrameOpts & {
  color?: string | null;
  image?: string | null;
};

/**
 * The backdrop's `background`, as one shorthand-free declaration block.
 *
 * The dim is a flat `linear-gradient` **layered above the image in the same
 * property**, rather than an overlay element or a pseudo-element. Both of those
 * would sit outside the `filter` and therefore not be blurred with the picture,
 * which reads as a sharp grey sheet over a soft photograph. A uniform gradient
 * blurs to itself, so this way the dim survives the blur unchanged and there is
 * one element instead of two.
 */
const backdropBackground = (style: FrameStyle): string => {
  const color = safeColor(style.color) ?? DEFAULT_BACKDROP_COLOR;
  const image = safeUrl(style.image);
  if (!image) return `  background-color: ${color};`;

  const dim = style.dim / 100;
  const layers = [
    dim > 0
      ? `linear-gradient(rgb(0 0 0 / ${dim}), rgb(0 0 0 / ${dim}))`
      : null,
    `url("${image}")`,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    `  background-color: ${color};`,
    `  background-image: ${layers};`,
    "  background-size: cover;",
    "  background-position: center;",
  ].join("\n");
};

export const buildFrameCss = (style: FrameStyle): string => {
  const blur = style.blur > 0 ? style.blur : 0;

  return `
@media (min-width: ${FRAME_BREAKPOINT_PX}px) {
  .${BACKDROP_CLASS} {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
${backdropBackground(style)}${
    blur
      ? `
    filter: blur(${blur}px);
    /* A blur samples past the element's edges and leaves a pale halo there.
       Scaling up by more than the blur radius pushes that halo off-screen. */
    transform: scale(1.1);`
      : ""
  }
  }

  [${LAYOUT_ATTR}="frame"] {
    position: relative;
    z-index: 1;
    margin-inline: auto;
    width: min(100%, ${style.w}px);
    height: 100dvh;
    overflow-y: auto;
    /* The column is the page now; a scroll that runs off its end must not chain
       to the document behind it, and must not arm pull-to-refresh. */
    overscroll-behavior: contain;
    /* Read the docblock before touching this. */
    contain: paint;${
      style.radius ? `\n    border-radius: ${style.radius}px;` : ""
    }${
      style.shadow
        ? "\n    box-shadow: 0 0 60px rgb(0 0 0 / 0.35), 0 0 0 1px rgb(0 0 0 / 0.06);"
        : ""
    }
  }
}
`;
};
