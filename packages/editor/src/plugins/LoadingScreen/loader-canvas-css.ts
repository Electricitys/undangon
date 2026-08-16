import { LOADER_ATTR } from "../../loader/vocabulary";

/**
 * The canvas half of the loading screen: unpin it, so it can be designed.
 *
 * ## Why it has to be unpinned
 *
 * On a published page the overlay is `position: fixed; inset: 0; z-index: 60`.
 * Left that way in the canvas it would cover the entire frame permanently — the
 * designer could edit the splash and *nothing else*, on every page, forever.
 * There is no state to toggle out of, either: the overlay's "dismissed" state is
 * invisible by definition, so a live-preview toggle of the sort ScrollSnap has
 * would only ever show a blank canvas.
 *
 * So it sits in the flow at device height, exactly where it will appear in the
 * reading order, and the published stylesheet pins it. The two rules that pin it
 * live in `loader/loader-css.ts` and are injected only at publish time, so this
 * is an override of a sheet that is not even present here — which is why it is
 * written as a positive statement rather than as `position: static !important`
 * on top of something.
 *
 * ## Where it is mounted
 *
 * `canvasCss` in `constants/default-options.ts`, the fourth sheet to ride there,
 * for the reason documented in `empty-state-css.ts`: `FrameView.renderBody`
 * rewrites `canvasCss` into the frame on **every** render. And `canvasCss` is
 * absent from `HEADLESS_RENDER_OPTIONS`, which is what guarantees none of this
 * reaches a published page.
 *
 * ## Why the label
 *
 * An unpinned loading screen is just a full-height section, indistinguishable
 * from a cover or a hero — and it behaves completely differently at publish
 * time. The corner tag is the only thing saying so while you edit it.
 */

const TAG_BG = "rgba(33, 28, 36, 0.72)";

export const LOADER_CANVAS_CSS = `
[${LOADER_ATTR}] {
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

[${LOADER_ATTR}]::after {
  content: "Loading screen — covers the page until it is ready";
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
