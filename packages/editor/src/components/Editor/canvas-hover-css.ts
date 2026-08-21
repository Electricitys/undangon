/**
 * The hover outline, drawn by us because the badge had to go.
 *
 * GrapesJS has no switch for the name badge alone: `customSpots: { hover: true }`
 * turns off the badge **and** the hover highlighter together. The badge is what
 * `CanvasIndicator` replaces — one label in a fixed place instead of one that
 * chases the cursor — but the highlight is worth keeping, so it is redrawn here.
 *
 * Three things make this safe under [ADR 0022], which is otherwise strict about
 * what an editor affordance may emit:
 *
 * 1. **`outline` costs no layout**, and clause 3 of that ADR says paint-only
 *    rules stay unlayered for exactly that reason. Nothing here can move a
 *    designer's element by a pixel.
 * 2. It is keyed on `gjs-hovered`, a class **core still applies** — only the
 *    *rendering* of the hover spot is disabled, not the class. So there is no
 *    second source of truth about what is hovered.
 * 3. It rides in `canvasCss`, which `HEADLESS_RENDER_OPTIONS` omits — the single
 *    guarantee that none of this reaches a published page.
 *
 * `:not(.gjs-selected)` because the selection already has core's own outline and
 * two overlapping outlines on the same element read as a rendering bug.
 */
export const CANVAS_HOVER_CSS = `
.gjs-hovered:not(.gjs-selected) {
  outline: 1px dashed rgba(99, 102, 241, 0.7);
  outline-offset: -1px;
}
`;
