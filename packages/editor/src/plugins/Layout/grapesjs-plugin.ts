import type { Plugin } from "grapesjs";
import {
  DEFAULT_BACKDROP_COLOR,
  LAYOUT_ATTR,
  safeColor,
  safeUrl,
} from "../../layout";
import { readLayout } from "./state";

/**
 * Keeps the canvas showing what a wide screen will show.
 *
 * `FRAME_CANVAS_CSS` (on `canvasCss`) has the rules; this supplies the numbers,
 * as inline custom properties on the canvas `<html>`.
 *
 * ## Four things here are the whole plugin
 *
 * - **The mode is stamped on `<body>` by hand.** On a published page the
 *   wrapper's attributes ride along for free — `ComponentWrapper.toHTML` emits
 *   the wrapper as the outer element, which is the whole reason the mode lives
 *   there. On the **canvas** it does not: the wrapper's view renders into the
 *   frame `<body>` without reflecting its attributes, so `data-srg-layout` never
 *   appears there and every rule keyed on it silently matches nothing. The
 *   canvas showed no frame at all until this line existed.
 * - **The values go on `<html>`, not `<body>`.** The canvas backdrop is
 *   `html::before`, and a pseudo-element cannot read a custom property set on
 *   its element's child — which `<body>` is. `plugins/ScrollSnap` owns
 *   `<html>`'s *attributes*; this owns its inline style. Different channels, no
 *   collision.
 * - **Inline style and a DOM attribute, never model state.** Both are a view of
 *   the wrapper's attributes, not a second copy. Writing either into the model
 *   would put a derived value in the saved project and give it a chance to
 *   disagree with the thing it was derived from.
 * - **Re-stamped on `canvas:frame:load`.** A device switch rebuilds the frame
 *   and nothing view-only survives it — the lesson `ScrollSnap/preview-plugin.ts`
 *   records, and the reason a one-shot stamp on ready is not enough.
 */
/** Everything this plugin writes, so switching modes can take all of it away. */
const PROPERTIES = [
  "--srg-frame-w",
  "--srg-frame-radius",
  "--srg-frame-shadow",
  "--srg-backdrop-color",
  "--srg-backdrop-blur",
  "--srg-backdrop-image",
];

export const GjsLayoutPlugin: Plugin = (editor) => {
  const stamp = () => {
    const doc = editor.Canvas.getDocument();
    const root = doc?.documentElement;
    const body = doc?.body;
    if (!root || !body) return;

    const state = readLayout(editor);
    const { style } = root;

    // Cleared rather than left stale: switching back to responsive has to take
    // the backdrop with it, and a `filter: blur(20px)` left behind on a page
    // with no frame is a canvas nobody can read.
    if (state.mode !== "frame") {
      body.removeAttribute(LAYOUT_ATTR);
      for (const name of PROPERTIES) style.removeProperty(name);
      return;
    }

    body.setAttribute(LAYOUT_ATTR, "frame");

    const image = safeUrl(state.image);

    style.setProperty("--srg-frame-w", `${state.w}px`);
    style.setProperty("--srg-frame-radius", `${state.radius}px`);
    style.setProperty(
      "--srg-frame-shadow",
      state.shadow
        ? "0 0 60px rgb(0 0 0 / 0.35), 0 0 0 1px rgb(0 0 0 / 0.06)"
        : "none",
    );
    style.setProperty(
      "--srg-backdrop-color",
      safeColor(state.color) ?? DEFAULT_BACKDROP_COLOR,
    );
    style.setProperty("--srg-backdrop-blur", `${state.blur}px`);
    // The dim rides on the image for the reason `frame-css.ts` gives: an overlay
    // outside the `filter` would be a sharp sheet over a soft photograph.
    style.setProperty(
      "--srg-backdrop-image",
      image
        ? [
            state.dim > 0
              ? `linear-gradient(rgb(0 0 0 / ${state.dim / 100}), rgb(0 0 0 / ${state.dim / 100}))`
              : null,
            `url("${image}")`,
          ]
            .filter(Boolean)
            .join(", ")
        : "none",
    );
  };

  editor.on("canvas:frame:load", stamp);
  // The panel writes attributes; this is how the canvas hears about it. Filtered
  // to the wrapper because every component edit in the document fires this.
  editor.on("component:update:attributes", (component) => {
    if (component === editor.Pages.getSelected()?.getMainComponent()) stamp();
  });
  editor.onReady(stamp);
};
