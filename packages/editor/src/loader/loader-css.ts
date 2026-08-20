import { OVERLAY_Z } from "../overlay/layers";
import {
  CSS_FAILSAFE_MS,
  LOADER_ARMED_ATTR,
  LOADER_ATTR,
  LOADER_STATE_ATTR,
} from "./vocabulary";

/**
 * The loading screen's stylesheet, and the safety argument it encodes.
 *
 * ## The invariant, stated against ADR 0015
 *
 * Animation's rule is *nothing may be hidden by CSS* — an element waiting to
 * enter is paused at frame 0 of its own animation, a state only the runtime can
 * write, so a page whose script never runs renders complete.
 *
 * A loading screen cannot honour that rule literally: hiding the page *is* the
 * feature. So it honours the property the rule exists to protect — **a page
 * whose JavaScript never runs must end up readable** — by inverting where the
 * script sits:
 *
 * | | animation | loading screen |
 * |---|---|---|
 * | who hides | CSS, reversibly | markup (an opaque overlay that simply exists) |
 * | who reveals | the runtime | **CSS, on a timer** |
 * | no JS at all | nothing was hidden | revealed after {@link CSS_FAILSAFE_MS} |
 *
 * In both cases a dead script degrades to *content visible*. That is the whole
 * point, and it is why the failsafe is a CSS animation rather than a
 * `setTimeout`: a `setTimeout` is JavaScript, and JavaScript is the thing being
 * insured against.
 *
 * ## Disarming
 *
 * A live runtime stamps {@link LOADER_ARMED_ATTR} as its first act, which sets
 * `animation: none` and hands dismissal entirely to the script and its own
 * (shorter, configurable) timeout. So the failsafe never competes with a working
 * page — it only fires when nothing was there to disarm it.
 *
 * ## Two details that are easy to get wrong
 *
 * - **`visibility`, not just `opacity`.** An `opacity: 0` overlay still swallows
 *   every tap. The transition delays `visibility` by the fade duration so it
 *   stays visible *through* the fade and then stops existing for hit-testing.
 * - **The overlay is not `display: none` when done.** Removing it from layout
 *   mid-fade would make it vanish instantly instead of fading.
 *
 * ## What this sheet deliberately does *not* declare
 *
 * It used to set `display: flex; align-items: center; justify-content: center`,
 * and those three were a quiet cascade bug. This sheet is concatenated **after**
 * the project's own `css` into one unlayered `<style>`
 * (`render-public-project.tsx`), so at equal specificity it wins — meaning a
 * designer who centred the splash differently in the Style Manager was overruled
 * on the published page and nowhere else. The overlay already carries
 * `flex items-center justify-center` on its model, so removing them changes
 * nothing about how an untouched splash renders and hands the cascade back.
 *
 * What is left is the *mechanism*: `position`, `inset`, `z-index`, `opacity`,
 * `visibility`, `animation`. Those must outrank the designer, because they are
 * what makes the overlay an overlay and what reveals it again.
 *
 * `--srg-loader-fade` is written by the runtime from the decoded options; the
 * fallback here is what a no-JS page would use if it ever reached the done state
 * (it cannot, but a stylesheet that depends on a variable always being set is a
 * stylesheet with a hole in it).
 */
export const buildLoaderCss = (): string => `
[${LOADER_ATTR}] {
  position: fixed;
  inset: 0;
  z-index: ${OVERLAY_Z.loader};
  opacity: 1;
  visibility: visible;
  /*
   * The no-JS reveal. \`forwards\` so it stays revealed, and a short duration
   * with a long delay so it costs nothing until it fires.
   */
  animation: srg-loader-failsafe 240ms linear ${CSS_FAILSAFE_MS}ms forwards;
  /* A splash is not a scroll surface, and a stray swipe must not move the page
   * behind it. \`contain\` rather than \`none\`, so a guest can still pinch-zoom
   * whatever the designer put in the middle — pinning \`touch-action\` outright
   * would be a WCAG 1.4.4 failure. */
  overscroll-behavior: contain;
}

@keyframes srg-loader-failsafe {
  to {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
}

/* A runtime is alive and owns dismissal from here. */
[${LOADER_ATTR}][${LOADER_ARMED_ATTR}] {
  animation: none;
}

[${LOADER_ATTR}][${LOADER_STATE_ATTR}="done"] {
  animation: none;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--srg-loader-fade, 400ms) ease,
    visibility 0s linear var(--srg-loader-fade, 400ms);
}

@media (prefers-reduced-motion: reduce) {
  [${LOADER_ATTR}][${LOADER_STATE_ATTR}="done"] {
    transition: none;
  }
}
`;
