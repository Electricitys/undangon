/**
 * The canvas half of designer mode: an outline, a frame hairline, and one label.
 *
 * ## Where this is mounted, and why it matters
 *
 * It is the **eighth** sheet appended to `canvasCss` in
 * `constants/default-options.ts`, for the reason documented there:
 * `FrameView.renderBody` writes `canvasCss` into the frame on *every* render, so
 * it survives a page switch, a device switch and an undo remount — whereas a
 * `<style>` appended on `canvas:frame:load` has to win a race with that same
 * render, and in practice loses it.
 *
 * `canvasCss` is also absent from `HEADLESS_RENDER_OPTIONS`, which is the single
 * guarantee that none of this reaches a published page.
 *
 * ## This sheet is paint-only, and that is the whole compliance story
 *
 * [ADR 0022] says an editor affordance never emits a declaration that can outrank
 * the designer's own, and names `position` as the property that broke the cover
 * block's scrim. The cheapest way to satisfy that rule is to emit nothing it
 * applies to: there is no `position` here, no `display`, no `width`, no `height`,
 * no `min-height`, no `transform`, no `margin`. Only `outline`, `cursor` and two
 * pseudo-elements.
 *
 * So, by ADR 0022 rule 3, all of it stays **unlayered** — deliberately, and for
 * the reason that rule gives: an `outline-none` utility must not be able to switch
 * the affordance off, and an outline costs no layout, so it cannot cost fidelity
 * against the published page either. There is no `@layer utilities` block and
 * therefore no layer order to restate; rule 2 forbids inventing a layer name and
 * this sheet never needs one.
 *
 * **If a future version wants to reserve height for a frame with no in-flow
 * content, that declaration does not belong here.** It is a layout declaration on
 * a designer's own element, and the honest place for it is the `aspect-ratio` the
 * "Free position" action writes as a real rule — visible in the Style Manager and
 * present on the published page. A canvas-only `min-height` would be a third copy
 * of the mistake `EMPTY_STATE_CSS` already documents: right in the editor, gone in
 * production.
 *
 * ## Why the stamp is on `<body>` rather than `<html>`
 *
 * Two reasons, and the second is the load-bearing one.
 *
 * `plugins/ScrollSnap` already owns an attribute on `<html>` and `plugins/Layout`
 * owns `<html>`'s inline custom properties, so `<body>` is simply the quieter
 * channel — `plugins/EmptyState`'s `DRAGGING_ATTR` is already there and the two do
 * not collide.
 *
 * But: both thumbnail paths screenshot **inside** the frame — `editor.tsx` feeds
 * the `gjs-frame` body to `htmlToBase64`, and `save-block-dialog.tsx` feeds
 * `component.getEl()`. So the clone root *is* the body, which means an `onclone`
 * can reach this attribute and strip it. On `<html>` it would sit on an ancestor
 * the clone does not carry, which happens to hide the outline — by accident,
 * not by design, and only for the full-canvas path. `docs/RISKS.md`
 * (`#affordance-in-thumbnails`) records that anything `canvasCss` paints lands in
 * the render; this is how that is answered rather than relied upon.
 */

/** On the canvas `<body>` while designer mode is on. The whole sheet's prefix. */
export const FREEPOS_ATTR = "data-srg-freepos";

/**
 * On a component that is a containing block for at least one free child.
 *
 * Stamped on the *parent of a free element*, not on every positioned box. A
 * dashed outline around every `relative` container in a long invitation is noise,
 * and noise is what makes a designer turn a mode off.
 */
export const FRAME_ATTR = "data-srg-posframe";

/** On a component the mode has an opinion about. `"free"`, or a refusal reason. */
export const DRAG_ATTR = "data-srg-drag";

/**
 * The human sentence for a refusal, shown only on the **selected** component.
 *
 * Selection-gated on purpose. [ADR 0024]'s "both states are labelled" applies —
 * a mode that silently does nothing to most elements reads as broken — but
 * labelling every refused element at once would paper the canvas. One label, on
 * the thing the designer just clicked, answers the only question they are asking.
 */
export const DRAG_LABEL_ATTR = "data-srg-drag-label";

const FREE_LINE = "rgba(59, 151, 227, 0.9)";
const FRAME_LINE = "rgba(120, 124, 148, 0.45)";
const REFUSE_LINE = "rgba(120, 124, 148, 0.3)";
const LABEL_BG = "rgba(38, 42, 58, 0.92)";

export const FREE_POSITION_CANVAS_CSS = `
/*
 * Everything below is prefixed by [${FREEPOS_ATTR}] on the canvas <body>, so the
 * entire sheet is inert with the mode off — the one-prefix flip that
 * \`scroll-snap-css.ts\` explains. A document that never turns designer mode on is
 * byte-identical to how it rendered before this feature existed.
 */

/* The frame a free element is positioned against. */
[${FREEPOS_ATTR}] [${FRAME_ATTR}] {
  outline: 1px dashed ${FRAME_LINE};
  outline-offset: -1px;
}

/* A free element: solid, and grabbable. */
[${FREEPOS_ATTR}] [${DRAG_ATTR}="free"] {
  outline: 1px solid ${FREE_LINE};
  outline-offset: -1px;
  cursor: move;
}

/*
 * A static element the drag will free by itself ([ADR 0045]). The cursor is the
 * affordance — it says "this moves" before anything is clicked — but there is
 * deliberately no resting outline: that would be the same noise on every static
 * box that the frame hairline avoids. On selection it inherits the dashed outline
 * and the hint label from the shared rules below.
 */
[${FREEPOS_ATTR}] [${DRAG_ATTR}="auto"] {
  cursor: move;
}

/*
 * "flow" — a static element in a *layout* container ([ADR 0047]) — has no rule
 * at all, deliberately: its drag is a flow reorder, and the Sorter's own
 * insertion placeholder is the affordance. The value exists for tests.
 */

/*
 * A refused element, but only while selected — an outline on every static box in
 * the document would be the same noise the frame hairline avoids.
 */
[${FREEPOS_ATTR}] .gjs-selected[${DRAG_ATTR}]:not([${DRAG_ATTR}="free"]):not([${DRAG_ATTR}="flow"]) {
  outline: 1px dashed ${REFUSE_LINE};
  outline-offset: -1px;
}

/*
 * The label. Unlayered like the rest, and a pseudo-element rather than a real
 * node: [ADR 0026] says the canvas element is the published element, so this
 * affordance must not add one.
 *
 * \`position: absolute\` here is on **our own pseudo-element**, never on the
 * designer's box — which is exactly the distinction [ADR 0022] draws. It needs a
 * containing block and deliberately does not create one: if the selected element
 * happens to be \`static\`, the label resolves against whatever ancestor is
 * positioned and lands near enough. Forcing \`position: relative\` on the host to
 * fix that is the precise regression [ADR 0022] was written about.
 */
[${FREEPOS_ATTR}] .gjs-selected[${DRAG_LABEL_ATTR}]::after {
  content: attr(${DRAG_LABEL_ATTR});
  position: absolute;
  left: 0;
  top: 100%;
  z-index: 2147483647;
  margin-top: 2px;
  padding: 2px 6px;
  border-radius: 3px;
  background: ${LABEL_BG};
  color: #fff;
  font: 500 11px/1.35 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
}
`;
