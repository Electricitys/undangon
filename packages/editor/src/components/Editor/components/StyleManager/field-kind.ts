/**
 * Which control a property renders as, and how tall a row is.
 *
 * ## Why this is a function and not a `switch` in the component
 *
 * The Design arrangement drops the text label above a field whose control already
 * carries a glyph — `L`, `T`, `W`, `H` and the rest, from `property-glyphs.ts`. That
 * is not a second judgement about which properties look better without a label: it
 * is exactly the question "does this render through `FieldValue`", because
 * `FieldValue` is the only field that draws a glyph.
 *
 * Asked twice, those two answers drift the first time a type is added — and the
 * failure is quiet, a field with a glyph *and* a redundant label, or worse a field
 * with neither. So the routing is decided once, here, and both the renderer and the
 * label rule read it.
 *
 * Pure and total: a property name and a type in, a kind out. No DOM, no React.
 */

/** The control a property is rendered by. One per branch of the field switch. */
export type FieldKind =
  | "bound"
  | "font-family"
  | "value"
  | "radio"
  | "select"
  | "color"
  | "slider"
  | "file"
  | "composite"
  | "stack";

/**
 * One row height for every control in the panel.
 *
 * ⚠️ **Not tidying — the panel had five heights.** Measured: 36px for a value
 * field, 32px for a select, 36px for a colour, 16px for a slider and a 54px floor
 * for a stack. Two of those were bugs rather than choices (`field-color`'s `h-8`
 * landed on a wrapper and never reached the `InputGroup`; `field-composite` passed
 * `size="sm"` to a bare `<input>`, where it became an HTML attribute and did
 * nothing). A panel cannot read as a rhythm while its rows disagree by 20px.
 *
 * 32px because that is what the `sm` select already is, so it is the height the
 * fewest controls have to change to meet.
 */
export const FIELD_H = "h-8";

/**
 * The control this property renders as.
 *
 * Order matters and mirrors the component exactly:
 *
 * 1. **A bound property renders as its binding**, whatever its type — it
 *    short-circuits everything below. Rendering a bound `color` as an ordinary
 *    colour input is how a binding used to get silently overwritten by the first
 *    click ([ADR 0038]).
 * 2. **`font-family` is routed by name**, ahead of the type switch, because its
 *    type is `select` but it wants the family picker.
 * 3. Then the type, with `value` as the fallback — which is where `z-index` and
 *    `rotate` land, since `PropertyFactory` has no definition for either and gives
 *    them `type: ''`.
 */
export const fieldKindFor = (
  property: { name: string; type: string },
  state: { isDataBound?: boolean } = {},
): FieldKind => {
  if (state.isDataBound) return "bound";
  if (property.name === "font-family") return "font-family";

  switch (property.type) {
    case "radio":
      return "radio";
    case "select":
      return "select";
    case "color":
      return "color";
    case "slider":
      return "slider";
    case "file":
      return "file";
    case "composite":
      return "composite";
    case "stack":
      return "stack";
    case "number":
    default:
      return "value";
  }
};

/**
 * Whether this control names itself, so a label above it would be a second name.
 *
 * Only `FieldValue` does, via the glyph in its leading addon. Everything else is a
 * select, a swatch or a segmented control with nothing on it to say which property
 * it edits, and dropping their labels would make the panel a guessing game.
 *
 * ⚠️ The glyph is a *visual* label only. It stays `role="presentation"` and the
 * accessible name goes on the input as `aria-label` — nothing in this panel had one
 * before, so this is where that gets fixed rather than where it gets lost.
 */
export const namesItself = (kind: FieldKind): boolean => kind === "value";
