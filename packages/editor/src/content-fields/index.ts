/**
 * Content Fields — the contract between a designer's template and a customer's
 * invitation.
 *
 * A designer declares *what content the customer must supply* (bride's name,
 * cover photo, event date…) and binds page elements to those fields. The
 * customer then fills a plain form instead of driving the full editor.
 *
 * Everything hangs off ONE reserved GrapesJS data source so every binding path
 * is deterministic:
 *
 *     content.values.<fieldName>
 *       └─ data.dataSources[{ id: 'content' }].records[{ id: 'values' }][fieldName]
 *
 * **Field definitions** live as extra keys on that source's `schema`, inside the
 * project JSON. GrapesJS' `DataFieldSchema` permits arbitrary keys and persists
 * `schema` verbatim, and `TemplateDataSchema`'s `additionalProperties: false`
 * applies only to the *top* level of `data` — so this needs no column of its own,
 * and copy-on-use carries the definitions to the invitation for free.
 *
 * **Customer answers** live in `invitations.contentValues` and are merged into
 * the record at render/load time by {@link withContentValues}. Keeping the
 * column authoritative rather than writing answers into `data` means one copy of
 * the truth, no drift, and answers that stay queryable.
 *
 * This module is a deliberately pure, dependency-free leaf: no React, no
 * `grapesjs` import. That lets a server component import it without pulling the
 * editor into the server bundle.
 */

// The id itself lives in `../data-sources/reserved`, alongside `guest`, because
// the Data Sources panel has to treat both the same way and did so in three
// separate places. Re-exported here so every existing `CONTENT_DS_ID` import
// keeps resolving.
export { CONTENT_DS_ID } from "../data-sources/reserved";

/** Reserved record id within `CONTENT_DS_ID`. */
export const CONTENT_RECORD_ID = "values";

/**
 * Field names must be plain identifiers. Resolution goes through lodash `get`,
 * which treats `.` and `[]` as path separators — a field named `a.b` would
 * silently resolve to nothing rather than erroring.
 */
export const CONTENT_FIELD_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Names that cannot be used as fields: `id` is the record's own key, `__p` is
 * GrapesJS internal bookkeeping, and `__layout` is where the form-layout
 * metadata lives (`layout.ts`) — it passes {@link CONTENT_FIELD_NAME_RE}, so
 * without this entry `contentFieldsFromSchema` would parse it as a field and a
 * designer could mint a field that overwrites the layout.
 */
export const RESERVED_CONTENT_FIELD_NAMES = ["id", "__p", "__layout"];

/**
 * How a field is edited. Distinct from `type` because GrapesJS only accepts its
 * own primitives in `schema[field].type`, while several controls (image, color,
 * url, textarea) all store a `string`.
 *
 * Keeping these separate is what fixes the mismatch the data-source editor used
 * to have: it offered `string | number | color | image` as a single "type",
 * where `color`/`image` are not GrapesJS primitives at all and `string`/`number`
 * had no matching renderer — so a `number` field silently rendered a text input,
 * and every field was stored with a type GrapesJS did not recognise.
 */
export type ContentFieldControl =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "datetime"
  | "select"
  | "boolean"
  | "color"
  | "image"
  | "url"
  | "repeater";

/**
 * Everything a *sub*-field of a repeater may be — that is, every control except
 * the repeater itself. Repeaters nest one level only; see
 * `docs/decisions/0009-repeatable-fields-on-grapesjs-collections.md`.
 */
export type ScalarContentFieldControl = Exclude<ContentFieldControl, "repeater">;

/**
 * GrapesJS' own primitive vocabulary for `schema[field].type`.
 *
 * `json` is a real member of GrapesJS' `DataFieldPrimitiveType` (alongside
 * `relation`, which we do not use). It is what lets the repeater live in
 * {@link CONTENT_FIELD_CONTROLS} like every other kind, rather than beside it —
 * which in turn keeps `checkContentFields`' `raw.type === control.type`
 * assertion working unchanged.
 */
export type ContentFieldType = "string" | "number" | "boolean" | "date" | "json";

/**
 * The single registry of editable field kinds — the vocabulary shared by the
 * Content Fields panel, the Data Sources record editor, and the field renderers.
 * Add a kind here and it appears in every picker at once.
 */
export const CONTENT_FIELD_CONTROLS: readonly {
  value: ContentFieldControl;
  label: string;
  type: ContentFieldType;
}[] = [
  { value: "text", label: "Short text", type: "string" },
  { value: "textarea", label: "Long text", type: "string" },
  { value: "image", label: "Image", type: "string" },
  { value: "color", label: "Colour", type: "string" },
  { value: "url", label: "Link", type: "string" },
  { value: "select", label: "Choice", type: "string" },
  { value: "number", label: "Number", type: "number" },
  { value: "boolean", label: "Yes / no", type: "boolean" },
  { value: "date", label: "Date", type: "date" },
  { value: "datetime", label: "Date & time", type: "date" },
  { value: "repeater", label: "Repeatable list", type: "json" },
];

/**
 * The controls a repeater's sub-fields may use — everything except a repeater.
 * Kept as a derived filter rather than a second hand-written list, so a kind
 * added to the registry above becomes available inside a repeater for free.
 */
export const SCALAR_CONTENT_FIELD_CONTROLS = CONTENT_FIELD_CONTROLS.filter(
  (c): c is (typeof CONTENT_FIELD_CONTROLS)[number] & {
    value: ScalarContentFieldControl;
  } => c.value !== "repeater",
);

/** Look up a control definition, falling back to plain text. */
export const contentFieldControl = (control?: unknown) =>
  CONTENT_FIELD_CONTROLS.find((c) => c.value === control) ??
  CONTENT_FIELD_CONTROLS[0]!;

/**
 * Best-effort control for a field whose schema predates the `control` key —
 * derived from its GrapesJS `type`, and tolerant of the legacy values the old
 * data-source editor wrote (`color`, `image`).
 */
export const inferContentFieldControl = (
  raw: Record<string, unknown>,
): ContentFieldControl => {
  if (CONTENT_FIELD_CONTROLS.some((c) => c.value === raw.control))
    return raw.control as ContentFieldControl;
  // The old editor stored the control *as* the type.
  if (CONTENT_FIELD_CONTROLS.some((c) => c.value === raw.type))
    return raw.type as ContentFieldControl;
  if (raw.type === "number") return "number";
  if (raw.type === "boolean") return "boolean";
  if (raw.type === "date") return "date";
  if (raw.type === "json") return "repeater";
  return "text";
};

/**
 * One column of a repeater — a scalar field, repeated per row.
 *
 * Deliberately a *subset* of {@link ContentFieldDef}: no `group` (a row is its
 * own group), no `order` (authoring order is the column order), and no nesting.
 */
export type ContentSubFieldDef = {
  /** Binding key *within a row*. Bound as `{collectionId, path: name}`. */
  name: string;
  type: ContentFieldType;
  control: ScalarContentFieldControl;
  label: string;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  default?: unknown;
  options?: string[];
};

export type ContentFieldDef = {
  /** Binding key. `content.values.<name>` resolves to this field. */
  name: string;
  type: ContentFieldType;
  control: ContentFieldControl;
  label: string;
  /** Optional section heading, so long forms group sensibly ("Couple", "Venue"). */
  group?: string;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  /** Designer-supplied fallback, shown in the editor and pre-filling the form. */
  default?: unknown;
  /** Choices for `control: "select"`. */
  options?: string[];
  /** Sort order within a group; ties fall back to authoring order. */
  order?: number;
  /**
   * Render at half the form's width, so related short fields (bride/groom)
   * share a row. Absent = full width. Coerced by `spanOf` — a repeater,
   * textarea or image renders full whatever this says.
   */
  span?: "half";
  /** Columns of a row. Only meaningful for `control: "repeater"`. */
  fields?: ContentSubFieldDef[];
  /** Singular noun for the add button and row headings: "Photo", "Agenda item". */
  itemLabel?: string;
  /** Row-count bounds, enforced in the customer form. */
  minItems?: number;
  maxItems?: number;
};

import {
  findSourceIndex,
  isPlainRecord,
  upsertDataRecord,
  type ProjectDataLike,
} from "./data-source";
import { CONTENT_DS_ID } from "../data-sources/reserved";

export * from "./data-source";
export * from "./collection-artifacts";
export * from "./layout";

const isRecord = isPlainRecord;

/**
 * A field definition, as the `content` source's `schema` stores it.
 *
 * The inverse of `readContentFields`, and the **only** serializer — it lived in the
 * Content Fields panel's provider until a block needed to declare its own field on
 * drop, and two copies of this that can drift is exactly how a field written by one
 * route stops being readable by the other.
 *
 * Note what is omitted: `name`, because it is the schema *key* and storing it twice
 * invites the two to disagree.
 */
export const contentFieldToSchemaEntry = (
  field: ContentFieldDef,
): Record<string, unknown> => ({
  type: field.type,
  control: field.control,
  label: field.label,
  ...(field.group && { group: field.group }),
  ...(field.required && { required: true }),
  ...(field.placeholder && { placeholder: field.placeholder }),
  ...(field.helpText && { helpText: field.helpText }),
  ...(field.default !== undefined && field.default !== "" && { default: field.default }),
  ...(field.options?.length && { options: field.options }),
  ...(field.order !== undefined && { order: field.order }),
  ...(field.span === "half" && { span: "half" }),
  // Repeater-only. Written unconditionally when present so that clearing the
  // last column persists as `fields: []` rather than leaving the previous list
  // behind — a commit replaces the whole schema, but only with what it is given.
  ...(field.control === "repeater" && { fields: field.fields ?? [] }),
  ...(field.itemLabel && { itemLabel: field.itemLabel }),
  ...(field.minItems !== undefined && { minItems: field.minItems }),
  ...(field.maxItems !== undefined && { maxItems: field.maxItems }),
});

/** The binding path a component should reference for `name`. */
export const contentFieldPath = (name: string): string =>
  `${CONTENT_DS_ID}.${CONTENT_RECORD_ID}.${name}`;

/** Whether `name` is usable as a content field name. */
export const isValidContentFieldName = (name: string): boolean =>
  CONTENT_FIELD_NAME_RE.test(name) && !RESERVED_CONTENT_FIELD_NAMES.includes(name);

/**
 * A field name derived from its human label — `"Bride Name"` → `brideName`.
 *
 * The name is a strict identifier and the label is free text, so a designer has
 * been translating between the two in their head on every single field. This is
 * that translation, run as they type in the Add-field dialog.
 *
 * Guaranteed to satisfy {@link isValidContentFieldName}, which is the whole
 * point: an autofill that can produce an invalid name is worse than no autofill,
 * because the error surfaces on a field the designer never touched. Diacritics
 * are folded rather than dropped (`"Perayaan"`/`"Perayaán"` must not diverge),
 * a leading digit is prefixed, an empty result and the reserved names fall back
 * to `field`.
 *
 * Hand-rolled rather than reaching for `slugify` (a declared dependency of this
 * package): this module is imported by the API and by server components, and is
 * deliberately kept import-free.
 *
 * `taken` suffixes `2`, `3`… on collision, so autofilling a second "Photo"
 * offers `photo2` instead of a name the dialog would reject on submit.
 */
export const contentFieldNameFromLabel = (
  label: string,
  taken: readonly string[] = [],
): string => {
  const words = (label ?? "")
    .normalize("NFD")
    // Combining marks, i.e. what `NFD` just split the accents into.
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);

  let base = words
    .map((word, index) =>
      index === 0
        ? word.charAt(0).toLowerCase() + word.slice(1)
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join("");

  // `1stPhoto` is not an identifier; `field1stPhoto` is.
  if (/^[0-9]/.test(base)) base = `field${base}`;
  if (!isValidContentFieldName(base)) base = "field";

  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}${n}`)) n += 1;
  return `${base}${n}`;
};

const findContentSourceIndex = (pd: ProjectDataLike): number =>
  findSourceIndex(pd, CONTENT_DS_ID);

/**
 * A field's `default`, coerced to the type its control actually stores.
 *
 * This exists because the Content Fields dialog holds every value in one text
 * input and used to write it back verbatim and trimmed — so a Number field's
 * default was the **string** `"25"`. That is not cosmetic. It travels into
 * `contentValues` on copy-on-use, and the customer's form types a number field as
 * `z.union([z.number(), z.literal("")])`, which rejects `"25"`. The result is a
 * Content tab whose **Save button silently does nothing**, because
 * `handleSubmit` never fires — the same failure class as the repeater bug in
 * [ADR 0009]. A designer who typed a placeholder into a Number field shipped a
 * template no customer could save.
 *
 * Applied on **read** rather than only on write, so templates already stored with
 * a string default are repaired everywhere at once — the canvas, the customer's
 * form and copy-on-use all pass through `readContentFields` — with no migration.
 *
 * Conservative by design: a value that cannot be coerced yields `undefined`, i.e.
 * "no default", which renders as empty. Guessing would be worse than blank on the
 * public render path. In particular it **never returns `NaN`**, which
 * `JSON.stringify` writes as `null` — that would re-break the customer's form from
 * the other direction.
 *
 * Dates stay **strings**: the customer's date inputs and `z.string()` both want
 * `"2026-11-14"` / the `datetime-local` form, and a `Date` survives neither JSON
 * nor the form.
 */
export const coerceContentDefault = (
  control: ContentFieldControl,
  raw: unknown,
): unknown => {
  if (raw === undefined || raw === null) return undefined;

  switch (control) {
    case "number": {
      if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
      const text = String(raw).trim();
      if (!text) return undefined;
      const parsed = Number(text);
      return Number.isFinite(parsed) ? parsed : undefined;
    }
    case "boolean": {
      if (typeof raw === "boolean") return raw;
      const text = String(raw).trim().toLowerCase();
      if (["true", "1", "yes"].includes(text)) return true;
      if (["false", "0", "no"].includes(text)) return false;
      return undefined;
    }
    case "repeater":
      // Rows are validated properly by `normalizeRepeaterValue`, which needs the
      // column list this function does not have. Here, only the shape.
      return Array.isArray(raw) ? raw : undefined;
    default: {
      // Every remaining control stores a string. An object would stringify to
      // `[object Object]`, which is never a value anyone meant.
      if (typeof raw === "object") return undefined;
      const text = String(raw).trim();
      return text === "" ? undefined : text;
    }
  }
};

/** A finite, non-negative integer, or `undefined`. Anything else is ignored. */
const positiveInt = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : undefined;

/**
 * The common half of a field definition: everything that does not depend on
 * whether it is a top-level field or a repeater column.
 *
 * Extracted so a sub-field is parsed by exactly the same rules as a field —
 * including the legacy `control`-stored-as-`type` migration — rather than by a
 * second, subtly different copy.
 */
const readScalarField = (
  name: string,
  raw: Record<string, unknown>,
): Omit<ContentSubFieldDef, "control" | "type"> & {
  control: ContentFieldControl;
  type: ContentFieldType;
} => {
  const control = contentFieldControl(inferContentFieldControl(raw));
  // Coerced, not trusted: the authoring dialog wrote every default as a trimmed
  // string, so stored templates carry `"25"` where a number belongs. See
  // `coerceContentDefault` for why that breaks the customer's form outright.
  const fallback = coerceContentDefault(control.value, raw.default);

  return {
    name,
    type: control.type,
    control: control.value,
    label: typeof raw.label === "string" && raw.label ? raw.label : name,
    ...(typeof raw.required === "boolean" && { required: raw.required }),
    ...(typeof raw.placeholder === "string" && { placeholder: raw.placeholder }),
    ...(typeof raw.helpText === "string" && { helpText: raw.helpText }),
    ...(fallback !== undefined && { default: fallback }),
    ...(Array.isArray(raw.options) && {
      options: raw.options.filter((o): o is string => typeof o === "string"),
    }),
  };
};

/**
 * A repeater's columns, read out of its `fields` key.
 *
 * Tolerant in the same way {@link readContentFields} is, and for the same
 * reason — this runs on the public render path, where a malformed template must
 * degrade rather than 500. A column is skipped when its name is unusable, when
 * it duplicates an earlier one, or when it is itself a repeater: repeaters nest
 * one level only, and a nested one would mint a duplicate `collectionId` that
 * GrapesJS rejects at render time anyway.
 */
const readSubFields = (raw: unknown): ContentSubFieldDef[] => {
  if (!Array.isArray(raw)) return [];

  const out: ContentSubFieldDef[] = [];
  const taken = new Set<string>();

  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const name = entry.name;
    if (typeof name !== "string" || !isValidContentFieldName(name)) continue;
    if (taken.has(name)) continue;

    const field = readScalarField(name, entry);
    if (field.control === "repeater") continue;

    taken.add(name);
    out.push(field as ContentSubFieldDef);
  }

  return out;
};

/**
 * The designer's field definitions, read out of the project JSON.
 *
 * Tolerant by design: a template authored before this feature has no `content`
 * source and yields `[]`, and any schema entry that is not a well-formed field
 * definition is skipped rather than throwing — this runs on the public render
 * path, where a malformed template must degrade, not 500.
 */
export function readContentFields(projectData: unknown): ContentFieldDef[] {
  if (!isRecord(projectData)) return [];
  const index = findContentSourceIndex(projectData as ProjectDataLike);
  if (index < 0) return [];

  return contentFieldsFromSchema(
    (projectData as ProjectDataLike).dataSources![index]!.schema,
  );
}

/**
 * The same parse, from the schema object itself.
 *
 * ## ⚠️ Prefer this, or {@link editorContentFields}, in anything that runs on an
 * editor event
 *
 * `readContentFields` is the render-path entry point and it is the *only* reason
 * this split exists. Reaching it needs a whole `projectData`, and
 * `editor.getProjectData()` serialises **every component and every style rule in
 * the document** to hand back an object from which exactly one key is then read.
 *
 * Measured on a 1,288-component / 1,718-rule template: `getProjectData()` is
 * **63 ms**, and reading the source's `schema` directly is **0.004 ms** — four
 * orders of magnitude, and `getProjectData()` is ~100% of the former. Three live
 * listeners used to take the slow path (`ContentFields/provider`,
 * `ContentBinding/use-content-binding`, and the latter is mounted **once per
 * rendered trait field**), so one keystroke in Sample mode cost 3–7 full project
 * serialisations. That was the whole of the Sample-mode lag. See [ADR 0033] and
 * `docs/RISKS.md {#getprojectdata-is-o-document}`.
 */
export function contentFieldsFromSchema(schema: unknown): ContentFieldDef[] {
  if (!isRecord(schema)) return [];

  const fields: ContentFieldDef[] = [];

  for (const [name, raw] of Object.entries(schema)) {
    if (!isValidContentFieldName(name) || !isRecord(raw)) continue;

    // Derive both from the control registry, so a field written by the older
    // data-source editor (which stored the control as the type, e.g.
    // `type: "image"`) still resolves to a sane renderer instead of silently
    // falling back to a text input.
    const field: ContentFieldDef = {
      ...readScalarField(name, raw),
      ...(typeof raw.group === "string" && { group: raw.group }),
      ...(typeof raw.order === "number" && { order: raw.order }),
      ...(raw.span === "half" && { span: "half" as const }),
    };

    if (field.control === "repeater") {
      // Emitted even with zero surviving columns: a designer mid-edit must not
      // watch the field vanish from the panel. The form says so instead.
      field.fields = readSubFields(raw.fields);
      if (typeof raw.itemLabel === "string" && raw.itemLabel) {
        field.itemLabel = raw.itemLabel;
      }
      const min = positiveInt(raw.minItems);
      const max = positiveInt(raw.maxItems);
      if (min !== undefined) field.minItems = min;
      if (max !== undefined) field.maxItems = max;
    }

    fields.push(field);
  }

  // Stable: explicit `order` first, then authoring order (Object.entries).
  return fields
    .map((field, i) => ({ field, i }))
    .sort((a, b) => {
      const ao = a.field.order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.field.order ?? Number.MAX_SAFE_INTEGER;
      return ao === bo ? a.i - b.i : ao - bo;
    })
    .map(({ field }) => field);
}

/**
 * Just enough of an editor to find the reserved source.
 *
 * Structural rather than `import type { Editor }` so this module — which is on the
 * headless render path — keeps stating that it needs one collection lookup and
 * nothing else. It also makes the function trivially callable from a test with a
 * two-line stand-in.
 */
export type ContentSchemaHost = {
  DataSources: {
    get: (id: string) => { get: (key: string) => unknown } | undefined;
  };
};

/**
 * The designer's field definitions, read straight off the live data source.
 *
 * **This is what an editor-side listener should call.** It returns the same thing
 * `readContentFields(editor.getProjectData())` does — `content-fields.test.ts`
 * asserts that — for ~1/15,000th of the cost, because `commit()` writes the schema
 * with `ds.set("schema", …)` and this reads that very attribute rather than a
 * serialised copy of it. It is also *fresher*: no snapshot in between.
 */
export const editorContentFields = (
  editor: ContentSchemaHost,
): ContentFieldDef[] =>
  contentFieldsFromSchema(editor.DataSources.get(CONTENT_DS_ID)?.get("schema"));

/** Heading for fields the designer gave no `group`. */
export const UNGROUPED_CONTENT_GROUP = "Details";

/**
 * Fields collected into sections, preserving the designer's ordering.
 *
 * Shared by the customer's Content tab, the designer's Sample form, the form
 * preview and the public onboarding wizard, so no two surfaces can present the
 * same fields in different orders — the Sample form exists precisely to show a
 * designer what a customer will see, which it fails to do the moment the
 * groupings diverge. Group order is first appearance in field order, which is
 * why "move a section" is a field move rather than stored metadata.
 *
 * `layout` (optional — every pre-existing caller behaves identically without
 * it) decorates each group with its `ContentGroupMeta`, today a `description`.
 */
export function groupContentFields(
  fields: ContentFieldDef[],
  layout?: import("./layout").ContentLayout,
): { name: string; fields: ContentFieldDef[]; description?: string }[] {
  return fields.reduce<
    { name: string; fields: ContentFieldDef[]; description?: string }[]
  >((acc, field) => {
    const name = field.group || UNGROUPED_CONTENT_GROUP;
    const group = acc.find((g) => g.name === name);
    if (group) group.fields.push(field);
    else {
      const description = layout?.groups[name]?.description;
      acc.push({
        name,
        fields: [field],
        ...(description !== undefined && { description }),
      });
    }
    return acc;
  }, []);
}

/**
 * A neutral colour for a colour column that has not been filled in.
 *
 * ⚠️ Not cosmetic. A colour column renders as an SVG swatch whose `fill` is the
 * row's value, and `defaultValue` on a resolver only fires for a **missing** key —
 * a blank row seeds the key as `""`, which is an invalid presentation-attribute
 * value, gets dropped, and inherits. Without a real seed here the swatch falls
 * back to whatever it inherits, and as *text* the column renders as nothing at
 * all. A visible grey says "not chosen yet" in both places.
 */
export const DEFAULT_COLOR_VALUE = "#d4d4d8";

/** A blank row: every declared column at its own default. */
export function repeaterRowDefaults(
  field: ContentFieldDef,
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const sub of field.fields ?? []) {
    row[sub.name] =
      sub.default !== undefined
        ? sub.default
        : sub.control === "boolean"
          ? false
          : sub.control === "color"
            ? DEFAULT_COLOR_VALUE
            : "";
  }
  return row;
}

/**
 * Coerce anything a jsonb column could hold into well-formed rows.
 *
 * This is the guard that stands between `contentValues` — which is
 * `z.record(z.string(), z.unknown())`, so genuinely anything — and GrapesJS'
 * `ComponentDataCollection`. It matters more than it looks: `getDataSourceItems`
 * does `Object.assign({}, items)` for a non-array, so the string `"abc"` becomes
 * a three-key object and renders **three ghost rows**. A customer who typed into
 * the wrong box would publish nonsense.
 *
 * Non-object rows are dropped, undeclared keys are dropped (a renamed column
 * must not leave its old value behind), and missing keys are filled from
 * {@link repeaterRowDefaults} so a partially-filled row still resolves.
 */
export function normalizeRepeaterValue(
  field: ContentFieldDef,
  value: unknown,
): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];

  const defaults = repeaterRowDefaults(field);
  const names = (field.fields ?? []).map((sub) => sub.name);

  return value.filter(isRecord).map((row) => {
    const out: Record<string, unknown> = { ...defaults };
    for (const name of names) {
      if (row[name] !== undefined && row[name] !== null) out[name] = row[name];
    }
    return out;
  });
}

/**
 * The designer's defaults, keyed by field name — used to pre-fill a new invitation.
 *
 * A repeater always yields **at least one row**, never `[]`, even when the
 * designer declared no `default`. That is not cosmetic. GrapesJS'
 * `getCollectionItems` sets `display:none` on the template item and only clears
 * it inside a loop that does not run for an empty collection — so a canvas that
 * renders zero rows bakes a `#<id>{display:none}` rule into the saved
 * stylesheet. A placeholder row means the designer sees their design, and the
 * rule is never minted in the first place. {@link withoutCollectionArtifacts}
 * cleans up after the case this cannot prevent (a customer emptying the list).
 */
export function contentFieldDefaults(
  projectData: unknown,
): Record<string, unknown> {
  return defaultsFor(readContentFields(projectData));
}

/**
 * {@link contentFieldDefaults} over an already-parsed field list, so the render
 * path parses the schema once rather than once per helper.
 */
const defaultsFor = (fields: ContentFieldDef[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.control === "repeater") {
      const declared = normalizeRepeaterValue(field, field.default);
      out[field.name] = declared.length
        ? declared
        : [repeaterRowDefaults(field)];
      continue;
    }
    if (field.default !== undefined) out[field.name] = field.default;
  }
  return out;
};

/**
 * Replaces the reserved `content` record with the customer's answers, returning
 * a NEW project object.
 *
 * Non-mutating on purpose: callers pass a fetched document that Next may cache
 * and that the editor holds in a `useMemo` — mutating it would leak one
 * invitation's answers into another render. Only the `content` entry is cloned;
 * `pages` (much the largest part) is shared by reference.
 *
 * Answers are layered over the designer's defaults, so a field the customer has
 * not filled falls back to the placeholder rather than rendering blank. Creates
 * the source and record when absent, so a template authored before this feature
 * still renders.
 */
export function withContentValues<T>(
  projectData: T,
  contentValues?: Record<string, unknown> | null,
): T {
  if (!isRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const fields = readContentFields(pd);
  const defaults = defaultsFor(fields);
  const answers = isRecord(contentValues) ? contentValues : {};

  // Drop undefined/null answers so they fall through to the designer's default.
  const merged: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(answers)) {
    if (value !== undefined && value !== null) merged[key] = value;
  }

  // Repeaters are replaced wholesale, never deep-merged: a customer with two
  // rows against a designer default of three means two rows, not three with one
  // overwritten. An explicitly empty array is a real answer — the customer
  // cleared the list — and survives; anything that is not an array at all is not
  // an answer, and falls back to the placeholder.
  for (const field of fields) {
    if (field.control !== "repeater") continue;
    const answer = answers[field.name];
    merged[field.name] = Array.isArray(answer)
      ? normalizeRepeaterValue(field, answer)
      : defaults[field.name];
  }

  return upsertDataRecord(projectData, {
    sourceId: CONTENT_DS_ID,
    recordId: CONTENT_RECORD_ID,
    values: merged,
  });
}

/**
 * Resets the reserved `content` record to the designer's defaults, returning a
 * NEW project object.
 *
 * Used on the invitation *write* path. `editor.getProjectData()` serializes
 * whatever is currently loaded — including the merged customer answers — so
 * saving without this would bake a second, divergent copy of the answers into
 * `data` alongside the authoritative `contentValues` column.
 */
export function withoutContentValues<T>(projectData: T): T {
  if (!isRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const index = findContentSourceIndex(pd);
  if (index < 0) return projectData;

  const sources = [...pd.dataSources!];
  sources[index] = {
    ...sources[index]!,
    records: [{ ...contentFieldDefaults(pd), id: CONTENT_RECORD_ID }],
  };

  return { ...pd, dataSources: sources } as T;
}

/**
 * The reserved `content` data source, built from a field list.
 *
 * The one builder for "a project that starts out knowing its content fields",
 * shared by the AI assembler (`spec/assemble.ts`) and the Templates create hook
 * that seeds a category's default fields. It used to live privately in the
 * assembler, where it hand-rolled the schema mapping and **omitted `fields`** —
 * so a repeater built this way silently lost its columns, and a column name is
 * what every per-row resolver in an agenda or a gallery is keyed on. Going
 * through {@link contentFieldToSchemaEntry} is what stops that returning.
 *
 * The record is seeded alongside the schema, not left for the first save: it is
 * what renders before anyone has filled anything in, and without it a fresh
 * template shows blanks where the design expects words.
 */
export const contentDataSource = (
  fields: ContentFieldDef[],
): {
  id: string;
  records: Record<string, unknown>[];
  schema: Record<string, Record<string, unknown>>;
} => {
  const schema: Record<string, Record<string, unknown>> = {};
  for (const field of fields) schema[field.name] = contentFieldToSchemaEntry(field);

  return {
    id: CONTENT_DS_ID,
    records: [{ ...defaultsFor(fields), id: CONTENT_RECORD_ID }],
    schema,
  };
};
