import { PANEL_CLASS, PORT_CLASS } from "./classes";

/**
 * The canvas half of the snap deck: by default the scroll port is **dismantled**.
 *
 * ## The authoring problem this solves
 *
 * A faithful canvas would render a real nested scroller — one device-height box
 * with panels two onward behind an inner scrollbar. Everything past panel one
 * would be invisible until you scrolled *inside* it, drag-and-drop into an
 * off-screen panel would be guesswork, and the Layers tree would be the only way
 * to reach most of the deck. So the default canvas view stacks the panels
 * linearly, all visible, all droppable, and the **Live snap** toggle
 * (`snap:preview`) puts the real port back when a designer wants to check it.
 *
 * ## Why the published page is unaffected
 *
 * This rides on `canvasCss` in `constants/default-options.ts`, next to the
 * animation and empty-state sheets, for the reason documented there:
 * `FrameView.renderBody` writes `canvasCss` into the frame on **every** render, so
 * it survives a page switch, a device switch and an undo remount — whereas a
 * `<style>` appended on `canvas:frame:load` has to win a race with that same
 * render. `canvasCss` is absent from `HEADLESS_RENDER_OPTIONS`, and that absence is
 * the guarantee none of this can reach a published page.
 *
 * ## Why `!important`, given it is already unlayered
 *
 * GrapesJS appends `canvasCss` into a `<style>` in the frame **body**, unlayered
 * and after the Tailwind CDN's head styles — so it already beats
 * `@layer utilities` with no specificity games. The `!important` is for the other
 * source: a designer's Style Manager rule lands in GrapesJS's own unlayered sheet
 * at `#component-id` specificity, which a class selector cannot outrank. Core does
 * the same thing for `.gjs-selected`.
 *
 * ## Fidelity survives the neutralisation
 *
 * Panels carry their own real height (`min-h-dvh`, `min-h-[Npx]`) rather than
 * `h-full`, and `100dvh` inside the canvas iframe resolves to the **device**
 * height, because every device in `deviceManager` declares an explicit `height`
 * — the fixed viewports in pixels, `responsive` as `100%` of the canvas column.
 * The dismantled canvas is therefore a pixel-accurate vertical stack of
 * device-height panels rather than an approximation of one.
 */

/**
 * Stamped on the canvas `<html>` while **Live snap** is on.
 *
 * An attribute rather than a class, matching the two flags that already exist —
 * `data-anim-ready` and `data-srg-dragging`. A class on a canvas element is
 * something both SelectorManager and a designer's Style Manager can see and act
 * on; an attribute is unambiguously not a design token.
 *
 * On `<html>` rather than `<body>` because `<body>` is crowded: core writes
 * `gjs-dashed`, `gjs-is__grabbing` and `gjs-no-select` there, and `EmptyState`
 * stamps `data-srg-dragging`. `documentElement` carries only `data-anim-ready`.
 * One owner per element.
 */
export const SNAP_LIVE_ATTR = "data-srg-snap-live";

/** GrapesJS's own selection blue, so the live outline reads as chrome. */
const ACCENT = "rgba(59, 151, 227, 0.5)";
const SEAM = "rgba(120, 124, 148, 0.35)";

export const SCROLL_SNAP_CANVAS_CSS = `
/*
 * Live snap off (the default): the port is not a port.
 *
 * \`display: block\` on both axes on purpose — it takes flex out of the authoring
 * view entirely, so a horizontal carousel's panels stack downward like a vertical
 * one's instead of running off the side of the frame.
 */
html:not([${SNAP_LIVE_ATTR}]) .${PORT_CLASS} {
  display: block !important;
  overflow: visible !important;
  scroll-snap-type: none !important;
  overscroll-behavior: auto !important;
  height: auto !important;
  max-height: none !important;
}

html:not([${SNAP_LIVE_ATTR}]) .${PANEL_CLASS} {
  scroll-snap-align: none !important;
  scroll-snap-stop: normal !important;
}

/*
 * A hairline between stacked panels, so N of them read as N screens rather than
 * as one long page. \`box-shadow\`, not \`border\` — a border changes the box size,
 * and the canvas would stop matching the published page by a pixel per panel.
 */
html:not([${SNAP_LIVE_ATTR}]) .${PANEL_CLASS} + .${PANEL_CLASS} {
  box-shadow: 0 -1px 0 ${SEAM};
}

/*
 * Live snap on: say which box stopped scrolling with the page, because a nested
 * scroller that looks identical to the document is genuinely confusing.
 *
 * \`outline\`, never \`border\` — the first rule in EMPTY_STATE_CSS, for the same
 * reason: an outline takes no space, so this costs no layout fidelity.
 */
html[${SNAP_LIVE_ATTR}] .${PORT_CLASS} {
  outline: 1px solid ${ACCENT};
  outline-offset: -1px;
}
`;
