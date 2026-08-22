/**
 * How wide the left plugin panel is, and the one rule about it.
 *
 * Its own module, and pure, for two reasons. The clamp is the only real logic in
 * the resize — everything else is pointer bookkeeping — so it should be testable
 * without a DOM. And the stored value is **untrusted input**: it comes back from
 * `localStorage`, where a stale key, a hand-edited value or a half-written string
 * can all produce something that is not a number. A `NaN` reaching a `style.width`
 * silently collapses the panel to nothing, with no error anywhere.
 */

/** Narrower than this and the Layers tree has no room for a name at all. */
export const PANEL_WIDTH_MIN = 240;

/** Wider than this and the canvas stops being the thing you are designing. */
export const PANEL_WIDTH_MAX = 560;

/** What `w-75` was before the panel could be resized, so nothing moves on upgrade. */
export const PANEL_WIDTH_DEFAULT = 300;

/** Per editor rather than per project: it is a workspace preference, not content. */
export const PANEL_WIDTH_KEY = "undangon:editor:left-panel-width";

/** How far an arrow key moves the edge. Big enough to feel, small enough to aim. */
export const PANEL_WIDTH_STEP = 16;

/**
 * A usable pixel width, from anything at all.
 *
 * Rounds, because a fractional width leaves the panel's border straddling a device
 * pixel and every row in it looking faintly blurred.
 */
export const clampPanelWidth = (value: unknown): number => {
  /**
   * ⚠️ Not a bare `Number(value)`. `null`, `""` and `[]` all coerce to **0**, which
   * is perfectly finite and would clamp to `PANEL_WIDTH_MIN` — so a cleared or
   * empty storage value would silently reopen the panel at its narrowest instead
   * of at the default. Only a real number, or a string that has something in it,
   * counts as a value at all.
   */
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;

  if (!Number.isFinite(numeric)) return PANEL_WIDTH_DEFAULT;
  return Math.round(
    Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, numeric)),
  );
};
