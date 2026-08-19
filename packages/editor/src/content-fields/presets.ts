/**
 * Category presets — the default content fields a new template starts with.
 *
 * A designer creating a wedding template used to open the Content Fields panel to
 * an empty list and invent the whole vocabulary by hand. That is not just tedious:
 * the starter blocks bind to `content.values.brideName`, `groomName`, `eventDate`
 * and friends, and **a binding to an undeclared field resolves to empty with no
 * error anywhere** — so one designer spelling it `bride_name` publishes a cover
 * that silently renders blank.
 *
 * So each category carries a default field set. It lives in the
 * `content-field-presets` collection, where an admin can edit it; the hardcoded
 * catalog in `apps/api/src/seeds/content-field-presets.ts` only ever *seeds* that
 * collection and is never re-applied, so an admin's edit survives every restart.
 *
 * This module is the pair of mappers between the two shapes — the stored row and
 * {@link ContentFieldDef} — and lives here rather than in either app because both
 * sides need it: the API reads presets in the Templates create hook, and the
 * editor's Content Fields panel reads them for its "Add preset fields" action.
 *
 * Pure and dependency-free, like its sibling `./index`: no React, no `grapesjs`.
 */

import {
  coerceContentDefault,
  contentFieldControl,
  isValidContentFieldName,
  normalizeRepeaterValue,
  type ContentFieldControl,
  type ContentFieldDef,
  type ContentSubFieldDef,
  type ScalarContentFieldControl,
} from "./index";

/**
 * One column of a repeater preset, as stored.
 *
 * Every property is optional and nullable because this mirrors what Payload
 * generates for an `array` field, and a half-filled row in the admin UI is a
 * normal state rather than an error.
 */
export type ContentFieldPresetColumnRow = {
  name?: string | null;
  label?: string | null;
  control?: string | null;
  required?: boolean | null;
};

/** One field of a preset, as stored. */
export type ContentFieldPresetFieldRow = {
  name?: string | null;
  label?: string | null;
  control?: string | null;
  group?: string | null;
  required?: boolean | null;
  placeholder?: string | null;
  helpText?: string | null;
  /**
   * Scalar default, held as text and coerced to the control's real type on read
   * by {@link coerceContentDefault} — exactly what the designer-facing dialog
   * does with its own single text input.
   */
  defaultValue?: string | null;
  options?: ({ value?: string | null } | null)[] | null;
  columns?: (ContentFieldPresetColumnRow | null)[] | null;
  itemLabel?: string | null;
  minItems?: number | null;
  maxItems?: number | null;
  /**
   * A repeater's sample rows. The one deliberate JSON escape hatch in the
   * collection: this is N rows whose columns are defined by a *sibling* array,
   * which Payload's schema cannot express as structured fields. Rubbish here is
   * absorbed by `normalizeRepeaterValue` rather than reaching GrapesJS.
   */
  defaultRows?: unknown;
};

/**
 * A `content-field-presets` document, structurally.
 *
 * Deliberately wider than the generated `ContentFieldPreset` type, which this
 * package cannot import (`payload-types` lives in the apps). Both apps pass their
 * generated document straight in, so assignability is checked at the call site
 * and a schema change that matters shows up as a compile error there.
 */
export type ContentFieldPresetDoc = {
  category?: string | null;
  label?: string | null;
  description?: string | null;
  isActive?: boolean | null;
  fields?: (ContentFieldPresetFieldRow | null)[] | null;
};

const text = (value?: string | null): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const columnFrom = (
  row: ContentFieldPresetColumnRow,
): ContentSubFieldDef | null => {
  const name = row.name?.trim() ?? "";
  if (!isValidContentFieldName(name)) return null;

  // A column may not itself be a repeater — repeaters nest exactly one level
  // (ADR 0009) — so an admin who picked one gets plain text rather than a
  // definition the row renderer has no case for.
  const control = contentFieldControl(row.control);
  const scalar =
    control.value === "repeater" ? contentFieldControl("text") : control;

  return {
    name,
    type: scalar.type,
    control: scalar.value as ScalarContentFieldControl,
    label: text(row.label) ?? name,
    ...(row.required && { required: true }),
  };
};

/**
 * Stored rows → field definitions.
 *
 * A row whose `name` is not a valid identifier is **dropped, not repaired**. It
 * could only have come from a hand edit, and a guessed name would bind to nothing
 * while looking like it worked — the exact failure this whole feature exists to
 * prevent. Duplicates are dropped for the same reason: the schema is keyed by
 * name, so the second one would silently overwrite the first.
 *
 * `order` is stamped from the row index, so the order an admin arranged in the
 * Payload UI is the order the customer's form renders in (`readContentFields`
 * sorts on explicit `order` first).
 */
export const presetFieldsFrom = (
  doc: ContentFieldPresetDoc | null | undefined,
): ContentFieldDef[] => {
  const out: ContentFieldDef[] = [];
  const seen = new Set<string>();

  for (const row of doc?.fields ?? []) {
    if (!row) continue;

    const name = row.name?.trim() ?? "";
    if (!isValidContentFieldName(name) || seen.has(name)) continue;
    seen.add(name);

    const control = contentFieldControl(row.control);
    const isRepeater = control.value === "repeater";

    const field: ContentFieldDef = {
      name,
      type: control.type,
      control: control.value,
      label: text(row.label) ?? name,
      order: out.length,
      ...(text(row.group) && { group: text(row.group) }),
      ...(row.required && { required: true }),
      ...(text(row.placeholder) && { placeholder: text(row.placeholder) }),
      ...(text(row.helpText) && { helpText: text(row.helpText) }),
      ...(control.value === "select" && {
        options: (row.options ?? [])
          .map((option) => text(option?.value))
          .filter((value): value is string => !!value),
      }),
      ...(isRepeater && {
        fields: (row.columns ?? [])
          .map((column) => (column ? columnFrom(column) : null))
          .filter((column): column is ContentSubFieldDef => !!column),
        ...(text(row.itemLabel) && { itemLabel: text(row.itemLabel) }),
        ...(typeof row.minItems === "number" && { minItems: row.minItems }),
        ...(typeof row.maxItems === "number" && { maxItems: row.maxItems }),
      }),
    };

    // The default is resolved last because a repeater's rows can only be
    // normalised once its columns are known.
    const value = isRepeater
      ? normalizeRepeaterValue(field, row.defaultRows)
      : coerceContentDefault(control.value, row.defaultValue);
    if (value !== undefined && !(Array.isArray(value) && !value.length)) {
      field.default = value;
    }

    out.push(field);
  }

  return out;
};

/**
 * A row on its way *in*, where every required column is known to be present.
 *
 * Separate from {@link ContentFieldPresetFieldRow} — the read shape — because the
 * two directions genuinely differ: a stored row may be half-filled by an admin
 * mid-edit, while one built from a `ContentFieldDef` never is. Collapsing them
 * would mean the seed's `payload.create` no longer type-checks against the
 * generated document, which is the only thing keeping the two schemas honest.
 */
export type ContentFieldPresetColumnWriteRow = {
  name: string;
  label: string;
  control: ScalarContentFieldControl;
  required?: boolean;
};

export type ContentFieldPresetFieldWriteRow = {
  name: string;
  label: string;
  control: ContentFieldControl;
  group?: string;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  defaultValue?: string;
  options?: { value: string }[];
  columns?: ContentFieldPresetColumnWriteRow[];
  itemLabel?: string;
  minItems?: number;
  maxItems?: number;
  defaultRows?: unknown[];
};

/**
 * Field definitions → stored rows. The seed's half of the pair.
 *
 * Lets the hardcoded catalog be authored as `ContentFieldDef[]` — type-checked,
 * and able to reuse the field declarations blocks already ship (`EVENT_DATE_FIELD`,
 * `AGENDA_FIELD`) rather than restating their shape in a second dialect.
 */
export const presetRowsFrom = (
  fields: ContentFieldDef[],
): ContentFieldPresetFieldWriteRow[] =>
  fields.map((field) => {
    const isRepeater = field.control === "repeater";
    return {
      name: field.name,
      label: field.label,
      control: field.control,
      ...(field.group && { group: field.group }),
      ...(field.required && { required: true }),
      ...(field.placeholder && { placeholder: field.placeholder }),
      ...(field.helpText && { helpText: field.helpText }),
      ...(field.options?.length && {
        options: field.options.map((value) => ({ value })),
      }),
      ...(isRepeater
        ? {
            columns: (field.fields ?? []).map((column) => ({
              name: column.name,
              label: column.label,
              control: column.control,
              ...(column.required && { required: true }),
            })),
            ...(field.itemLabel && { itemLabel: field.itemLabel }),
            ...(field.minItems !== undefined && { minItems: field.minItems }),
            ...(field.maxItems !== undefined && { maxItems: field.maxItems }),
            // `Array.isArray` rather than `!== undefined`: `defaultRows` holds
            // rows, and a scalar smuggled in here would reach the admin UI's JSON
            // box as something it cannot render.
            ...(Array.isArray(field.default) && { defaultRows: field.default }),
          }
        : field.default !== undefined && { defaultValue: String(field.default) }),
    };
  });
