import { BACKDROP_CLASS } from "./frame-css";
import {
  DEFAULT_BACKDROP_COLOR,
  FRAME_BREAKPOINT_PX,
  FRAME_DEFAULTS,
  LAYOUT_ATTR,
} from "./vocabulary";

/**
 * The canvas half of the mobile frame.
 *
 * ## Why the canvas needs its own sheet at all
 *
 * On a published page the frame column is a `<div>` and the backdrop is a
 * sibling element `collect.ts` emits. On the canvas the wrapper **is** `<body>`,
 * there is no sibling to emit, and there is no render pass to emit it from — so
 * the backdrop is painted by `html::before` instead, and the whole thing has to
 * work from static CSS plus a handful of custom properties.
 *
 * Those properties are written onto the canvas `<html>` element by
 * `plugins/Layout/grapesjs-plugin.ts`, as **inline style, never as model
 * state** — a device switch rebuilds the frame and anything view-only has to be
 * re-stamped, which is the lesson `plugins/ScrollSnap/preview-plugin.ts`
 * records. They live on `<html>` rather than `<body>` because `html::before`
 * draws the backdrop and a pseudo-element cannot read a property set on its
 * element's child.
 *
 * ## It rides on `canvasCss`
 *
 * Like the five sheets already there: `FrameView.renderBody` writes `canvasCss`
 * into the frame on **every** render, so this survives a page switch, a device
 * switch and an undo remount for free — whereas a `<style>` appended on
 * `canvas:frame:load` has to win a race with that same render, and in practice
 * does not. Its absence from `HEADLESS_RENDER_OPTIONS` is what keeps it off a
 * published page.
 *
 * ## The cascade, per ADR 0022
 *
 * `canvasCss` lands unlayered in the frame body, so it beats `@layer utilities`
 * regardless of specificity — which would make it un-overridable by a designer's
 * own utility class. The layer statement below restores the order the Tailwind
 * CDN set up, and the two purely cosmetic declarations sit in `utilities` behind
 * `:where()`, at zero specificity, so a designer can still win them.
 *
 * **Everything that makes the frame a frame stays unlayered**, and one of those
 * is not obvious: `margin-inline: auto`. It was in `utilities` first, and the
 * column rendered hard against the left edge of the canvas — because the
 * Tailwind browser build emits its preflight *unlayered*, so `body { margin: 0 }`
 * outranked a layered rule no matter how the layers were ordered. `width`
 * survived the same rule only because preflight does not set one. Centring is
 * structure here, not decoration: losing it does not restyle the frame, it
 * misplaces it.
 */
export const FRAME_CANVAS_CSS = `
@layer theme, base, components, utilities;

@media (min-width: ${FRAME_BREAKPOINT_PX}px) {
  html:has(> body[${LAYOUT_ATTR}="frame"]) {
    background-color: var(--srg-backdrop-color, ${DEFAULT_BACKDROP_COLOR});
  }

  html:has(> body[${LAYOUT_ATTR}="frame"])::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background-color: var(--srg-backdrop-color, ${DEFAULT_BACKDROP_COLOR});
    background-image: var(--srg-backdrop-image, none);
    background-size: cover;
    background-position: center;
    filter: blur(var(--srg-backdrop-blur, 0px));
    transform: scale(1.1);
  }

  body[${LAYOUT_ATTR}="frame"] {
    position: relative;
    z-index: 1;
    margin-inline: auto;
    width: min(100%, var(--srg-frame-w, ${FRAME_DEFAULTS.w}px));
    height: 100dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
    contain: paint;
  }

  @layer utilities {
    :where(body[${LAYOUT_ATTR}="frame"]) {
      border-radius: var(--srg-frame-radius, 0);
      box-shadow: var(--srg-frame-shadow, none);
    }
  }
}

/*
 * The published page draws its backdrop with a real element. The canvas draws it
 * with a pseudo-element, so if a block ever ships that class it must not paint a
 * second one on top.
 */
.${BACKDROP_CLASS} {
  display: none;
}
`;
