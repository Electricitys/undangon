/**
 * Form layout — the designer's arrangement of the customer's content form.
 *
 * Two pieces, both stored inside the reserved `content` source's `schema` so
 * copy-on-use carries them to the invitation for free and a template written
 * before this feature reads identically to before:
 *
 * - **Per-field width**: `schema[field].span = "half"` — read into
 *   {@link ContentFieldDef.span} by `contentFieldsFromSchema` like every other
 *   field key. Width is a property of a field, not a position: there is no
 *   column model to keep consistent.
 * - **Group metadata**: one reserved `__layout` entry on the same schema object,
 *   holding what field entries cannot express — today only a per-group
 *   `description`, the onboarding wizard's step subtitle.
 *
 * What is deliberately **not** stored: group order. It stays derived from field
 * order (first appearance), exactly as `groupContentFields` has always computed
 * it — one source of truth, so a reorder is a field move and nothing can
 * disagree. See `docs/decisions/0050-*`.
 *
 * Like the rest of this module, everything here is pure, tolerant, and on the
 * public render path: garbage parses to an empty layout, never a throw.
 */

import type { ContentFieldDef } from "./index";
import { findSourceIndex, isPlainRecord, type ProjectDataLike } from "./data-source";
import { CONTENT_DS_ID } from "../data-sources/reserved";

/**
 * The reserved schema key `__layout` lives under. It passes the field-name
 * regex, so it is *also* listed in `RESERVED_CONTENT_FIELD_NAMES` — without
 * that, `contentFieldsFromSchema` would parse it as a field, and a designer
 * could mint a field that overwrites the layout.
 */
export const CONTENT_LAYOUT_KEY = "__layout";

/** What a group carries beyond its name (which lives on its member fields). */
export type ContentGroupMeta = {
  /** Shown under the section heading, and as the wizard step's subtitle. */
  description?: string;
};

export type ContentLayout = {
  groups: Record<string, ContentGroupMeta>;
};

const EMPTY_LAYOUT: ContentLayout = { groups: {} };

/**
 * The layout, read off the `content` source's schema object.
 *
 * Tolerant like `contentFieldsFromSchema`: no `__layout`, a malformed one, or a
 * malformed entry inside it all degrade to "no metadata" rather than throwing —
 * this runs on the public render path.
 */
export const readContentLayout = (schema: unknown): ContentLayout => {
  if (!isPlainRecord(schema)) return EMPTY_LAYOUT;
  const raw = (schema as Record<string, unknown>)[CONTENT_LAYOUT_KEY];
  if (!isPlainRecord(raw) || !isPlainRecord(raw.groups)) return EMPTY_LAYOUT;

  const groups: Record<string, ContentGroupMeta> = {};
  for (const [name, meta] of Object.entries(raw.groups)) {
    if (!isPlainRecord(meta)) continue;
    const description =
      typeof meta.description === "string" && meta.description.trim()
        ? meta.description
        : undefined;
    if (description !== undefined) groups[name] = { description };
  }
  return { groups };
};

/**
 * The layout, read out of a whole project object — the render-path twin of
 * `readContentFields`, for callers (server components, the API) that hold a
 * fetched document rather than a live schema.
 */
export const readContentLayoutFromProject = (
  projectData: unknown,
): ContentLayout => {
  if (!isPlainRecord(projectData)) return EMPTY_LAYOUT;
  const pd = projectData as ProjectDataLike;
  const index = findSourceIndex(pd, CONTENT_DS_ID);
  if (index < 0) return EMPTY_LAYOUT;
  return readContentLayout(pd.dataSources![index]!.schema);
};

/**
 * The serialized `__layout` schema entry — or nothing at all.
 *
 * The single serializer, mirroring `contentFieldToSchemaEntry`'s role for
 * fields. Empty metadata emits `undefined` rather than `{groups:{}}`, so a
 * template whose layout was never touched stays byte-identical to one written
 * before this feature existed.
 */
export const contentLayoutToSchemaEntry = (
  layout: ContentLayout,
): Record<string, unknown> | undefined => {
  const groups: Record<string, ContentGroupMeta> = {};
  for (const [name, meta] of Object.entries(layout.groups)) {
    if (meta.description?.trim()) groups[name] = { description: meta.description };
  }
  return Object.keys(groups).length ? { groups } : undefined;
};

/** A new layout with `group`'s metadata set (or cleared, when meta is empty). */
export const withGroupMeta = (
  layout: ContentLayout,
  group: string,
  meta: ContentGroupMeta,
): ContentLayout => {
  const groups = { ...layout.groups };
  if (meta.description?.trim()) groups[group] = { description: meta.description };
  else delete groups[group];
  return { groups };
};

/**
 * A new layout with `from`'s metadata carried to `to`.
 *
 * On a rename **onto an existing group** the two merge; the target's own
 * metadata wins, because the surviving heading is the one the designer chose to
 * keep. Orphaned keys (a group whose fields were all moved away) are harmless —
 * never consulted — and cleaned up here opportunistically when renamed over.
 */
export const renameGroupInLayout = (
  layout: ContentLayout,
  from: string,
  to: string,
): ContentLayout => {
  const moved = layout.groups[from];
  const groups = { ...layout.groups };
  delete groups[from];
  if (moved && !groups[to]) groups[to] = moved;
  return { groups };
};

/**
 * The width a field actually renders at.
 *
 * The one place the coercion rule lives, so the panel badge, the customer form
 * and the designer preview cannot disagree: a repeater, a long-text area and an
 * image picker are full-width whatever a stale `span` says — half a grid cell
 * cannot hold any of them.
 */
export const spanOf = (field: ContentFieldDef): "full" | "half" => {
  if (field.span !== "half") return "full";
  if (
    field.control === "repeater" ||
    field.control === "textarea" ||
    field.control === "image"
  ) {
    return "full";
  }
  return "half";
};
