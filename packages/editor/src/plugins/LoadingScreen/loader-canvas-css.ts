import { LOADER_ATTR, LOADER_PREVIEW_ATTR } from "../../loader/vocabulary";
import { OVERLAY_Z } from "../../overlay/layers";

/**
 * The canvas half of the loading screen: **two states**, one per question a
 * designer can be asking about a splash.
 *
 * ## Unpinned, which is the default
 *
 * On a published page the overlay is `position: fixed; inset: 0` at
 * {@link OVERLAY_Z}`.loader`. Left that way in the canvas it would cover the
 * entire frame permanently — the designer could edit the splash and *nothing
 * else*, on every page, forever. So by default it sits in the flow at device
 * height, exactly where it appears in the reading order, and the published
 * stylesheet is what pins it.
 *
 * The two rules that pin it live in `loader/loader-css.ts` and are injected only
 * at publish time, so this is an override of a sheet that is not even present
 * here — which is why the unpinned block is written as a positive statement
 * rather than as `position: static !important` on top of something.
 *
 * ## Pinned, which is a designer's explicit request
 *
 * The `previewOverlay` trait stamps {@link LOADER_PREVIEW_ATTR} onto the element
 * — from the DOM only, never through the model — and this sheet puts the overlay
 * back where it will actually be. That is the only way to judge the things that
 * are *about* being an overlay: a translucent scrim, a colour that has to work
 * against the section underneath, contrast on a photo.
 *
 * ADR 0018's consequences said there was no live-preview toggle here, because
 * "the dismissed state is invisible by definition". That is still true and it is
 * a different question: this toggles between *unpinned for editing* and *pinned
 * as published*, and neither of those is the dismissed state. See ADR 0024.
 *
 * ## Why this sheet stays unlayered, against ADR 0022
 *
 * ADR 0022 says an editor affordance must lose the cascade — layer it, wrap it
 * in `:where()`, let a real utility win. That rule is about affordances *drawn
 * over* a designer's work: a hairline, a label, a drop hint.
 *
 * This sheet is not an affordance, it is a **mirror of a published stylesheet**,
 * and that sheet pins the overlay unlayered. A layered, zero-specificity version
 * would let a stray `relative` on the overlay defeat the preview — the preview
 * would then show something the published page will not do, which is the one
 * failure a preview must not have. So it keeps `!important`, deliberately, and
 * the corner labels below are pseudo-elements, which ADR 0022 rule 3 leaves
 * unlayered anyway.
 *
 * ## Where it is mounted
 *
 * `canvasCss` in `constants/default-options.ts`, for the reason documented in
 * `empty-state-css.ts`: `FrameView.renderBody` rewrites `canvasCss` into the
 * frame on **every** render. And `canvasCss` is absent from
 * `HEADLESS_RENDER_OPTIONS`, which is what guarantees none of this reaches a
 * published page.
 *
 * ## Why the labels
 *
 * An unpinned loading screen is just a full-height section, indistinguishable
 * from a cover or a hero — and it behaves completely differently at publish
 * time. A pinned one is worse: it looks like the editor has hung. The corner tag
 * is the only thing saying which of the two you are looking at, and how to get
 * out of the second one.
 */

const TAG_BG = "rgba(33, 28, 36, 0.72)";

/** The corner tag, shared by both states so only its text differs. */
const tag = (selector: string, content: string) => `
${selector}::after {
  content: "${content}";
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
  padding: 3px 10px;
  border-radius: 999px;
  background: ${TAG_BG};
  color: #fff;
  font: 500 11px/1.4 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
}
`;

const UNPINNED = `[${LOADER_ATTR}]:not([${LOADER_PREVIEW_ATTR}])`;
const PINNED = `[${LOADER_ATTR}][${LOADER_PREVIEW_ATTR}]`;

export const LOADER_CANVAS_CSS = `
${UNPINNED} {
  position: relative !important;
  inset: auto !important;
  z-index: auto !important;
  min-height: 100dvh;
  opacity: 1 !important;
  visibility: visible !important;
  pointer-events: auto !important;
  /* The published failsafe must never run in the canvas: it would fade the
   * splash out from under the designer 15 seconds into editing it. */
  animation: none !important;
  transition: none !important;
}

${PINNED} {
  position: fixed !important;
  inset: 0 !important;
  z-index: ${OVERLAY_Z.loader} !important;
  opacity: 1 !important;
  visibility: visible !important;
  pointer-events: auto !important;
  /* Same reason as above, and it matters more here: a pinned splash that faded
   * away mid-edit would look exactly like the preview switching itself off. */
  animation: none !important;
  transition: none !important;
}
${tag(UNPINNED, "Loading screen — covers the page until it is ready")}
${tag(PINNED, "Loading screen preview — uncheck “Preview: pin overlay on canvas” to edit the page")}
`;
