/**
 * The lifted element's one canvas rule.
 *
 * ## Paint-only, per [ADR 0022] rule 3
 *
 * `opacity` costs no layout and cannot outrank a designer's own declaration in
 * any way that changes the published page — the same compliance class as
 * `outline`. The sheet rides `canvasCss`, which `HEADLESS_RENDER_OPTIONS`
 * deliberately omits, so nothing here can reach a guest.
 *
 * The attribute is written to the **raw DOM** for the duration of one drag and
 * removed on every exit path — the EmptyState channel: a model write would land
 * in the saved project, the published HTML and the undo stack. It is registered
 * in `strip-affordances.ts` because both thumbnail paths screenshot the live
 * canvas DOM.
 */

/** On the element(s) being flow-dragged, while the pointer is down. */
export const LIFTED_ATTR = "data-srg-lifted";

export const DROP_PREVIEW_CANVAS_CSS = `
/* The dragged element recedes while its ghost leads — see plugins/DropPreview. */
[${LIFTED_ATTR}] {
  opacity: 0.4;
}
`;
