/**
 * The arithmetic behind Sample mode, kept out of React so it can be tested.
 *
 * `packages/editor` has no jsdom and no testing-library — every test here is a
 * plain `.test.ts`. So the rules that actually matter (what counts as empty, how a
 * default merges into a schema entry, how a row list changes) live in this pure
 * module, and the components stay thin enough to verify by reading.
 */

import { isPlainRecord } from "../../content-fields";

/**
 * Whether a sample value means "no default".
 *
 * `""` and `[]` are included because a designer clearing a box is saying "ship
 * nothing here", and storing `default: ""` would differ from storing no default
 * at all in exactly one place — `contentFieldDefaults`, which tests
 * `!== undefined` — leaving an empty string in every customer's `contentValues`.
 *
 * **`false` is deliberately not empty.** A switch turned off is an answer. It also
 * costs nothing to keep: "no default" and `default: false` both resolve to a falsy
 * value downstream, so keeping it is the honest option rather than the clever one.
 */
export const isEmptySample = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

/**
 * A NEW schema object with `name`'s `default` set to `value`, or removed when the
 * value is empty.
 *
 * Merges into the existing entry rather than rebuilding it, so no sibling key —
 * `label`, `control`, a repeater's `fields` — can be dropped by a write that only
 * meant to change the sample.
 *
 * Returns the input unchanged when `name` is not already a declared field. That
 * guard matters: a stale input left mounted after its field was deleted would
 * otherwise resurrect the field as a `{default}`-only entry, which
 * `readContentFields` would then read back as an untyped text field.
 */
export const withSchemaDefault = (
  schema: Record<string, unknown>,
  name: string,
  value: unknown,
): Record<string, unknown> => {
  const entry = schema[name];
  if (!isPlainRecord(entry)) return schema;

  const next = { ...entry };
  if (isEmptySample(value)) delete next.default;
  else next.default = value;

  return { ...schema, [name]: next };
};

/**
 * Row operations for a repeatable field's sample.
 *
 * Every one of these returns a **brand-new array**, and that is load-bearing
 * rather than stylistic: GrapesJS records are Backbone models, whose `set`
 * compares with `_.isEqual`. An array mutated in place is equal to the value
 * already stored, so no `change` event fires, no resolver re-resolves, and the
 * canvas silently keeps showing the old rows with no error anywhere. Anyone
 * "optimising" a `map` into a `splice` here breaks live preview invisibly.
 */
export type SampleRow = Record<string, unknown>;

export const rowsAppended = (rows: SampleRow[], row: SampleRow): SampleRow[] => [
  ...rows,
  row,
];

export const rowsRemoved = (rows: SampleRow[], index: number): SampleRow[] =>
  rows.filter((_, i) => i !== index);

/** Swaps `index` with its neighbour. Out-of-range moves are a no-op. */
export const rowsMoved = (
  rows: SampleRow[],
  index: number,
  direction: -1 | 1,
): SampleRow[] => {
  const target = index + direction;
  if (index < 0 || target < 0 || index >= rows.length || target >= rows.length) {
    return rows;
  }

  const next = [...rows];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
};

/** One cell of one row, replaced. */
export const rowsWithCell = (
  rows: SampleRow[],
  index: number,
  column: string,
  value: unknown,
): SampleRow[] =>
  rows.map((row, i) => (i === index ? { ...row, [column]: value } : row));
