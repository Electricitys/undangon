/**
 * The one canvas-only rule the video component needs, and the cost it pays for.
 *
 * ## Why it exists
 *
 * `grapesjs-plugin.ts` drops core's wrapper `div` so the canvas element *is* the
 * published element — a `<video>` for `so`, an `<iframe>` for an embed. That
 * wrapper was doing a second job nobody wrote down: catching the designer's
 * clicks. Core gives the inner media element `gjs-no-pointer` and lets the
 * wrapper be the hit target, which is the only reason a YouTube embed is
 * selectable on a canvas at all — a cross-origin iframe swallows every pointer
 * event over its area, and the event never reaches the frame document GrapesJS
 * listens on.
 *
 * With no wrapper there is nothing to catch them, so the iframe opts out of hit
 * testing instead. A `<video>` is deliberately **not** covered: it is a normal
 * element in the frame's own document, clicking it selects it as usual, and it is
 * the self-hosted case this whole change is about.
 *
 * ## The cost, stated plainly
 *
 * An embedded YouTube or Vimeo video can no longer be selected by clicking it on
 * the canvas. It is selected from the Layer Manager — which already renders a
 * video icon for it (`plugins/Layers/layer-manager/layer-item.tsx`) — or reached
 * from the canvas indicator's ancestor breadcrumb. Once selected, its name and
 * actions are on that indicator and the resizer still lives in `.gjs-cv-tools`
 * outside the frame, so moving and resizing work normally. (There is no badge or
 * toolbar since ADR 0028.) Recorded in `RISKS.md`.
 *
 * The alternative was to keep a wrapper and add it to the published page instead.
 * That breaks the cover block's background music: its runtime does
 * `dialog.querySelector(".media-player").play()`, and `.media-player` is the
 * class on a `provider: "so"` video node, so a wrapper would hand it a `<div>`.
 *
 * ## Why it is layered
 *
 * ADR 0022. `pointer-events` is a declaration a designer can legitimately want to
 * set, so it goes inside `@layer utilities` at zero specificity: a real
 * `pointer-events-auto` on the element beats it, and where nothing competes it
 * still applies. Unlayered it would outrank every Tailwind utility regardless of
 * specificity, which is the trap that ADR argues from.
 */

export const VIDEO_CANVAS_CSS = `
/*
 * Tailwind's own layer order, restated. Not a new layer name — ADR 0022, rule 2.
 */
@layer theme, base, components, utilities;

@layer utilities {
  /*
   * Embeds only. \`[data-gjs-type]\` is what \`ComponentView.updateAttributes\`
   * stamps on every canvas element, so this cannot match a published page — and
   * this sheet never reaches one anyway, since it rides \`canvasCss\` and is
   * absent from \`HEADLESS_RENDER_OPTIONS\`.
   */
  :where(iframe[data-gjs-type="video"]) {
    pointer-events: none;
  }
}
`;
