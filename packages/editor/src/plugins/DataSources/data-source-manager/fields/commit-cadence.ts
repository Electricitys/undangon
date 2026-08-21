import type { ContentFieldControl } from "../../../../content-fields";

/**
 * When a control's value is durable enough to persist.
 *
 * `"blur"` — the value arrives as a **stream**, so the canvas follows it on a
 * short live write and the expensive, durable write waits for blur, Enter, or a
 * long idle.
 *
 * `"change"` — the control emits one **already-settled** value, so both halves run
 * at once. Making a switch wait would only make it feel broken.
 */
export type CommitOn = "blur" | "change";

/**
 * The controls that emit one settled value rather than a stream.
 *
 * A native `date` / `datetime-local` input belongs here even though it can be
 * typed into: browsers fire `change` only on a complete, valid value, so there is
 * no partial state to debounce.
 */
const DISCRETE: ReadonlySet<ContentFieldControl> = new Set([
  "boolean",
  "date",
  "datetime",
]);

/**
 * One answer, read by both surfaces that need it.
 *
 * ⚠️ **Single-sourced on purpose.** Content Fields *Sample* mode has two kinds of
 * input — record-bound scalars through `FieldRegistry`, and repeater cells through
 * `SampleControl`, which cannot use `recordBound` because a cell is an array
 * element rather than a record field. Both need this classification and neither
 * can be derived from the other, so a per-surface list would be two lists that
 * silently disagree the day a control is added. See [ADR 0033].
 *
 * `select` is deliberately **`"blur"`**: with no declared options it degrades to a
 * free-text input (`controls.tsx`), and a dropdown pick simply arrives as one
 * change that the idle commit settles a moment later. `color` and `image` are
 * hybrids for the same reason — each renders a text input, and their pickers (the
 * hue slider, the asset dialog) never blur the input they write into, so the idle
 * commit is what covers them.
 */
export const commitOnFor = (control: ContentFieldControl): CommitOn =>
  DISCRETE.has(control) ? "change" : "blur";
