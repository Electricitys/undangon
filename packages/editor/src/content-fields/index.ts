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

/** Reserved data source id holding the customer-editable content. */
export const CONTENT_DS_ID = "content";
/** Reserved record id within {@link CONTENT_DS_ID}. */
export const CONTENT_RECORD_ID = "values";

/**
 * Field names must be plain identifiers. Resolution goes through lodash `get`,
 * which treats `.` and `[]` as path separators — a field named `a.b` would
 * silently resolve to nothing rather than erroring.
 */
export const CONTENT_FIELD_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Names that cannot be used as fields: `id` is the record's own key and `__p` is
 * GrapesJS internal bookkeeping.
 */
export const RESERVED_CONTENT_FIELD_NAMES = ["id", "__p"];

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
  | "url";

/** GrapesJS' own primitive vocabulary for `schema[field].type`. */
export type ContentFieldType = "string" | "number" | "boolean" | "date";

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
];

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
  return "text";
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
};

/** Minimal structural view of the bits of a GrapesJS project we touch. */
type DataSourceLike = {
  id?: unknown;
  schema?: Record<string, Record<string, unknown>>;
  records?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};
type ProjectDataLike = { dataSources?: DataSourceLike[]; [key: string]: unknown };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The binding path a component should reference for `name`. */
export const contentFieldPath = (name: string): string =>
  `${CONTENT_DS_ID}.${CONTENT_RECORD_ID}.${name}`;

/** Whether `name` is usable as a content field name. */
export const isValidContentFieldName = (name: string): boolean =>
  CONTENT_FIELD_NAME_RE.test(name) && !RESERVED_CONTENT_FIELD_NAMES.includes(name);

const findContentSourceIndex = (pd: ProjectDataLike): number =>
  Array.isArray(pd.dataSources)
    ? pd.dataSources.findIndex((ds) => ds?.id === CONTENT_DS_ID)
    : -1;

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

  const schema = (projectData as ProjectDataLike).dataSources![index]!.schema;
  if (!isRecord(schema)) return [];

  const fields: ContentFieldDef[] = [];

  for (const [name, raw] of Object.entries(schema)) {
    if (!isValidContentFieldName(name) || !isRecord(raw)) continue;

    // Derive both from the control registry, so a field written by the older
    // data-source editor (which stored the control as the type, e.g.
    // `type: "image"`) still resolves to a sane renderer instead of silently
    // falling back to a text input.
    const control = contentFieldControl(inferContentFieldControl(raw));

    fields.push({
      name,
      type: control.type,
      control: control.value,
      label: typeof raw.label === "string" && raw.label ? raw.label : name,
      ...(typeof raw.group === "string" && { group: raw.group }),
      ...(typeof raw.required === "boolean" && { required: raw.required }),
      ...(typeof raw.placeholder === "string" && { placeholder: raw.placeholder }),
      ...(typeof raw.helpText === "string" && { helpText: raw.helpText }),
      ...(raw.default !== undefined && { default: raw.default }),
      ...(Array.isArray(raw.options) && {
        options: raw.options.filter((o): o is string => typeof o === "string"),
      }),
      ...(typeof raw.order === "number" && { order: raw.order }),
    });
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

/** The designer's defaults, keyed by field name — used to pre-fill a new invitation. */
export function contentFieldDefaults(
  projectData: unknown,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of readContentFields(projectData)) {
    if (field.default !== undefined) out[field.name] = field.default;
  }
  return out;
}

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
  const defaults = contentFieldDefaults(pd);
  const answers = isRecord(contentValues) ? contentValues : {};

  // Drop undefined/null answers so they fall through to the designer's default.
  const merged: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(answers)) {
    if (value !== undefined && value !== null) merged[key] = value;
  }

  const sources = Array.isArray(pd.dataSources) ? [...pd.dataSources] : [];
  const index = findContentSourceIndex(pd);
  const existing = index >= 0 ? sources[index]! : undefined;

  const record = { ...merged, id: CONTENT_RECORD_ID };
  const next: DataSourceLike = {
    ...(existing ?? { id: CONTENT_DS_ID, schema: {} }),
    records: [record],
  };

  if (index >= 0) sources[index] = next;
  else sources.push(next);

  return { ...pd, dataSources: sources } as T;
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
