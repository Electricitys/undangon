/**
 * Which arrangement the Style panel is showing.
 *
 * Pure and its own module for the same two reasons `Layout/panel-width.ts` is: the
 * coercion is the only real logic, so it should be testable without a DOM; and the
 * stored value is **untrusted input** — it comes back from `localStorage`, where a
 * stale key or a hand-edited string can be anything at all.
 *
 * ## The names avoid "designer"
 *
 * "Designer mode" is already taken, and by something else entirely: it is the label
 * of `FREE_POSITION_COMMAND` in the top bar, and of `PluginFreePosition` itself.
 * Two different things called the same name in one editor is how a bug report
 * becomes unanswerable, so these are **Design** and **CSS**.
 */

/** `design` groups properties the way a design tool does; `css` is the sector list. */
export type PanelMode = "design" | "css";

export const PANEL_MODES: readonly PanelMode[] = ["design", "css"];

/** Per editor rather than per project: a workspace preference, not content. */
export const PANEL_MODE_KEY = "undangon:editor:style-panel-mode";

/**
 * Design, because the grouped arrangement is the one a designer opening a template
 * for the first time can work from. The CSS list is still one click away, and the
 * choice is remembered — so anyone who wants the old panel sets it once.
 */
export const PANEL_MODE_DEFAULT: PanelMode = "design";

/**
 * A real mode, from anything at all.
 *
 * Total by construction: every input that is not one of the two known strings
 * becomes the default. No `null`, no empty string, no half-written JSON reaches the
 * panel as a mode it cannot render.
 */
export const coercePanelMode = (value: unknown): PanelMode =>
  typeof value === "string" && (PANEL_MODES as readonly string[]).includes(value)
    ? (value as PanelMode)
    : PANEL_MODE_DEFAULT;
