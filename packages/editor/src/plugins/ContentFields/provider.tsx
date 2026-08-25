"use client";

import { useEditorMaybe } from "@grapesjs/react";
import type { DataRecord } from "grapesjs";
import {
  createContext,
  FC,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  CONTENT_DS_ID,
  CONTENT_LAYOUT_KEY,
  CONTENT_RECORD_ID,
  ContentFieldDef,
  ContentGroupMeta,
  ContentLayout,
  contentFieldToSchemaEntry,
  contentLayoutToSchemaEntry,
  editorContentFields,
  normalizeRepeaterValue,
  readContentLayout,
  renameGroupInLayout,
  repeaterRowDefaults,
  withGroupMeta,
} from "../../content-fields";
import { syncRepeatBlocks } from "./repeat-blocks";
import {
  placementsOf,
  renameGroup as renameGroupPlacements,
  type FieldPlacement,
} from "./reorder";
import { withSchemaDefault } from "./sample-values";
import { updateDataRecord } from "../../data-sources/update-record";

type ContentFieldsContextValue = {
  fields: ContentFieldDef[];
  /** Names already taken, so the dialog can reject duplicates. */
  names: string[];
  /**
   * Group metadata from the reserved `__layout` schema entry — what a section
   * carries beyond its name (today: a description). Group *order* is not here;
   * it is derived from field order, so moving a section is a {@link reorder}.
   */
  layout: ContentLayout;
  /** Create or replace a field definition. `name` is the identity. */
  upsert: (field: ContentFieldDef) => void;
  /**
   * Add a whole batch, **skipping every name that already exists**.
   *
   * The skip is the contract, not an optimisation: this is how a category preset
   * is pulled into a template that already has fields, and a designer who
   * relabelled `brideName` must keep their label. Same rule `ensureAgendaField`
   * follows. Returns the names actually added, so the caller can say so.
   */
  addMany: (fields: ContentFieldDef[]) => string[];
  remove: (name: string) => void;
  /**
   * The whole list, in its new order — the only write that changes arrangement.
   *
   * Takes the list rather than a "move this one" instruction because a drag can
   * re-order *and* re-home in a single gesture, and because the panel already
   * knows the order it is showing: grouped, the displayed sequence is not the
   * stored one, and a primitive that only knew "up" or "down" could not say what
   * the designer just did. See {@link FieldPlacement}.
   */
  reorder: (placements: FieldPlacement[]) => void;
  /**
   * Re-home every field of a section under a new heading, carrying its
   * `__layout` metadata across — one commit, one undo step. `from: null` names
   * the ungrouped bucket. Renaming onto an existing section merges the two,
   * which the dialog states rather than prevents. `meta`, when given, replaces
   * the section's metadata in the same commit (the rename dialog edits both).
   */
  renameGroup: (from: string | null, to: string, meta?: ContentGroupMeta) => void;
  /** Set or clear one section's `__layout` metadata. */
  setGroupMeta: (group: string, meta: ContentGroupMeta) => void;
  /** The reserved `values` record, created if absent. Sample mode writes here. */
  contentRecord: () => DataRecord | null;
  /**
   * Sample mode's write: the live record **and** the field's stored `default`.
   *
   * The two halves are the whole feature. The record is what the canvas resolves
   * bindings against, so writing it is what makes the design update as the
   * designer types. The schema `default` is what `contentFieldDefaults` reads, so
   * writing it is what makes a customer's invitation start out complete rather
   * than blank.
   *
   * ⚠️ **They also cost wildly different amounts, so they run at different
   * cadences.** `commit: false` — a keystroke — does the record only. The schema
   * write is a whole-schema `set` plus a `data` event that re-runs
   * `syncRepeatBlocks` and every panel's listener, and it changes nothing the
   * designer can see; it happens on blur. See [ADR 0033].
   *
   * The default is `true`, so a caller that has not thought about it persists —
   * losing a designer's value is a worse failure than a slow one.
   */
  setSampleValue: (
    name: string,
    value: unknown,
    mode?: { commit?: boolean },
  ) => void;
};

const ContentFieldsContext = createContext<ContentFieldsContextValue | null>(null);

/**
 * Whether two reads of the schema describe the same form.
 *
 * `JSON.stringify` rather than a hand-written deep compare: a field carries a
 * repeater's nested column list, so shallow is not enough, and the definitions are
 * small, key-ordered by the same producer, and read from the same place — the
 * stringify is microseconds and cannot be wrong in the direction that matters. A
 * false *negative* costs one re-render; a false positive would freeze the panel,
 * and identical serialisations of the same producer's output cannot give one.
 */
const sameFields = (a: ContentFieldDef[], b: ContentFieldDef[]): boolean =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/**
 * Read/write access to the designer's content field definitions, which live on
 * the reserved `content` data source's `schema` (see `../../content-fields`).
 *
 * Ensures the source exists on mount, so the panel works on a template authored
 * before this feature — and so the customer's answers have somewhere to land.
 */
const EMPTY_LAYOUT: ContentLayout = { groups: {} };

/**
 * Same job as {@link sameFields}, same reasoning — and the same trap it guards:
 * without the compare, a Sample-mode keystroke's `data` event would hand the
 * panel a fresh layout object and re-render the form being typed into.
 */
const sameLayout = (a: ContentLayout, b: ContentLayout): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

export const ContentFieldsProvider: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();
  const [fields, setFields] = useState<ContentFieldDef[]>([]);
  const [layout, setLayout] = useState<ContentLayout>(EMPTY_LAYOUT);

  /** The reserved source, created on first access. */
  const source = useCallback(() => {
    if (!editor) return null;
    const existing = editor.DataSources.get(CONTENT_DS_ID);
    if (existing) return existing;

    // A single well-known record id keeps every binding path deterministic.
    // Note: NOT the DataSources plugin's `add()` helper — that hardcodes
    // `schema: { id, name }` before spreading options, which would stamp
    // phantom fields onto this source.
    return editor.DataSources.add({
      id: CONTENT_DS_ID,
      records: [{ id: CONTENT_RECORD_ID }],
      schema: {},
    });
  }, [editor]);

  // Re-read on any data source change so the list reflects undo/redo and
  // project loads, not just our own edits.
  useEffect(() => {
    if (!editor) return;
    const events = "data data:add data:remove data:update";

    /**
     * ⚠️ **`editorContentFields`, never `readContentFields(getProjectData())`.**
     *
     * This runs on every data event, and `getProjectData()` is O(document) — 63 ms
     * on a 1,288-component template, for one key. See the note on
     * `contentFieldsFromSchema` and [ADR 0033].
     *
     * And the **result is compared before it is stored.** `setFields` with a fresh
     * array re-renders every row in the panel and invalidates `repeatSignature`,
     * and the overwhelmingly common data event here is a *sample value* write,
     * which changes no field definition at all. Without the guard, typing in Sample
     * mode re-rendered the form it was being typed into.
     */
    const sync = () => {
      const next = editorContentFields(editor);
      setFields((current) => (sameFields(current, next) ? current : next));
      const nextLayout = readContentLayout(
        editor.DataSources.get(CONTENT_DS_ID)?.get("schema"),
      );
      setLayout((current) =>
        sameLayout(current, nextLayout) ? current : nextLayout,
      );
    };

    source();
    sync();
    editor.on(events, sync);
    return () => {
      editor.off(events, sync);
    };
  }, [editor, source]);

  /**
   * Only what a repeat block is actually built from.
   *
   * `readContentFields` returns a fresh array on every `data` event, and a schema
   * write triggers one — so depending on `fields` identity meant every keystroke
   * in Sample mode removed and re-added every repeat entry (`syncRepeatBlocks` is
   * remove-then-add by design, because `BlockManager.add` is not an upsert). That
   * is disruptive if the Blocks panel is open, and pointless: a sample value
   * changes none of the inputs below.
   */
  const repeatSignature = useMemo(
    () =>
      JSON.stringify(
        fields
          .filter((f) => f.control === "repeater")
          .map((f) => [f.name, f.label, f.fields]),
      ),
    [fields],
  );

  // One Blocks-panel entry per repeatable field, pre-bound to it. Driven off the
  // same `fields` the panel renders, so declaring a repeater is all it takes to
  // be able to place one — there is no second step and nothing to keep in step.
  useEffect(() => {
    if (!editor) return;
    syncRepeatBlocks(editor, editorContentFields(editor));
    // `repeatSignature` rather than `fields`: see above. No suppression needed —
    // switching to `editorContentFields(editor)` removed the `fields` reference
    // that used to make the dep list incomplete, and ESLint flagged the leftover
    // directive as unused.
  }, [editor, repeatSignature]);

  const commit = useCallback(
    (schema: Record<string, unknown>) => {
      const ds = source();
      if (!ds) return;
      // Full `set`, not `upSchema` — the latter is an Object.assign merge and so
      // cannot express a deletion.
      ds.set("schema", schema as never);
      ds.trigger("data");
    },
    [source],
  );

  /** Current raw schema, so edits are expressed as a whole-object replace. */
  const rawSchema = useCallback((): Record<string, unknown> => {
    const ds = source();
    const schema = ds?.get("schema");
    return schema && typeof schema === "object" ? { ...(schema as object) } : {};
  }, [source]);

  const upsert = useCallback(
    (field: ContentFieldDef) => {
      commit({ ...rawSchema(), [field.name]: contentFieldToSchemaEntry(field) });
    },
    [commit, rawSchema],
  );

  const remove = useCallback(
    (name: string) => {
      const { [name]: _dropped, ...rest } = rawSchema();
      commit(rest);
    },
    [commit, rawSchema],
  );

  /**
   * Reordering rewrites every field's `order` rather than shuffling object keys,
   * because key order is not a contract we should rely on across a JSON
   * round-trip through Postgres.
   *
   * `group` is written from the placement in the same pass, so a drag that
   * carries a field under another heading lands as one commit — one undo step,
   * and one `syncRepeatBlocks` run. It is written **only when non-empty**, the
   * same convention `contentFieldToSchemaEntry` follows, so re-homing a field to
   * "no section" deletes the key rather than storing `""`.
   *
   * A name that is not in the schema is skipped, not created: the panel is
   * rendering what it last read, and a field deleted from another surface in
   * between must stay deleted.
   */
  const reorder = useCallback(
    (placements: FieldPlacement[]) => {
      // ⚠️ This loop walks *placements*, never the schema's own keys — which is
      // what keeps the reserved `__layout` entry (and anything else that is not
      // a field) out of the restamp.
      const schema = rawSchema();
      placements.forEach(({ name, group }, index) => {
        const entry = schema[name];
        if (!entry || typeof entry !== "object") return;
        const { group: _previous, ...rest } = entry as Record<string, unknown>;
        schema[name] = { ...rest, ...(group && { group }), order: index };
      });
      commit(schema);
    },
    [commit, rawSchema],
  );

  /** Replace the reserved `__layout` entry in `schema`, in place. */
  const stampLayout = useCallback(
    (schema: Record<string, unknown>, nextLayout: ContentLayout) => {
      const entry = contentLayoutToSchemaEntry(nextLayout);
      if (entry) schema[CONTENT_LAYOUT_KEY] = entry;
      else delete schema[CONTENT_LAYOUT_KEY];
    },
    [],
  );

  const renameGroup = useCallback(
    (from: string | null, to: string, meta?: ContentGroupMeta) => {
      // Both halves — every member's `group` key and the `__layout` entry — in
      // ONE commit: two would put a half-renamed section on the undo stack and
      // re-run `syncRepeatBlocks` twice.
      const schema = rawSchema();
      const placements = renameGroupPlacements(placementsOf(fields), from, to);
      placements.forEach(({ name, group }, index) => {
        const entry = schema[name];
        if (!entry || typeof entry !== "object") return;
        const { group: _previous, ...rest } = entry as Record<string, unknown>;
        schema[name] = { ...rest, ...(group && { group }), order: index };
      });

      let nextLayout =
        from === null ? layout : renameGroupInLayout(layout, from, to);
      if (meta) nextLayout = withGroupMeta(nextLayout, to, meta);
      stampLayout(schema, nextLayout);

      commit(schema);
    },
    [commit, fields, layout, rawSchema, stampLayout],
  );

  const setGroupMeta = useCallback(
    (group: string, meta: ContentGroupMeta) => {
      const schema = rawSchema();
      stampLayout(schema, withGroupMeta(layout, group, meta));
      commit(schema);
    },
    [commit, layout, rawSchema, stampLayout],
  );

  /** The single reserved record, created on demand. */
  const contentRecord = useCallback((): DataRecord | null => {
    const ds = source();
    if (!ds) return null;
    return (
      ds.getRecord(CONTENT_RECORD_ID) ??
      ds.addRecord({ id: CONTENT_RECORD_ID }) ??
      null
    );
  }, [source]);

  const addMany = useCallback(
    (incoming: ContentFieldDef[]): string[] => {
      const schema = rawSchema();
      const added: ContentFieldDef[] = [];

      for (const field of incoming) {
        if (schema[field.name] !== undefined) continue;
        schema[field.name] = contentFieldToSchemaEntry(field);
        added.push(field);
      }
      if (!added.length) return [];

      // Restamp `order` across **every** field, exactly as `move` does, rather
      // than numbering only the new ones. A field with no `order` sorts last
      // (`readContentFields` uses MAX_SAFE_INTEGER), so numbering the additions
      // alone would jump them ahead of the designer's existing, unnumbered
      // fields — the opposite of appending.
      [...fields.map((f) => f.name), ...added.map((f) => f.name)].forEach(
        (name, index) => {
          const entry = schema[name];
          if (entry && typeof entry === "object") {
            schema[name] = { ...(entry as object), order: index };
          }
        },
      );

      // One commit for the batch. `commit` is a whole-schema `set` plus a
      // trigger, and every one of them re-runs `syncRepeatBlocks` — which is
      // remove-then-add by design, so a per-field loop would rebuild the Blocks
      // panel once per field.
      commit(schema);

      // The record too, or the canvas shows the new fields resolving to nothing
      // until the next save and reload. Same two-halves reasoning as
      // `setSampleValue`: the schema is the contract, the record is what the
      // designer actually sees.
      const record = contentRecord();
      if (record) {
        const values: Record<string, unknown> = {};
        for (const field of added) {
          if (field.control === "repeater") {
            // Never zero rows, for the reason `contentFieldDefaults` spells out:
            // an empty collection bakes `#<id>{display:none}` into the saved
            // stylesheet the moment the canvas renders it.
            const rows = normalizeRepeaterValue(field, field.default);
            values[field.name] = rows.length ? rows : [repeaterRowDefaults(field)];
            continue;
          }
          if (field.default !== undefined) values[field.name] = field.default;
        }
        updateDataRecord(record, values);
      }

      return added.map((field) => field.name);
    },
    [commit, contentRecord, fields, rawSchema],
  );

  const setSampleValue = useCallback(
    (name: string, value: unknown, mode?: { commit?: boolean }) => {
      const isCommit = mode?.commit !== false;
      const record = contentRecord();
      // The canvas first, so the designer sees the change immediately even if the
      // schema write is the slower half. `notify` is what separates the cheap half
      // from the expensive one: the resolvers watch the *record*, so the canvas
      // updates from this `set` alone, while the collection's `data` event is what
      // wakes every panel and is therefore held back until the value settles.
      if (record) updateDataRecord(record, { [name]: value }, { notify: isCommit });

      if (!isCommit) return;

      const schema = rawSchema();
      const next = withSchemaDefault(schema, name, value);
      // `withSchemaDefault` returns the input untouched for an undeclared field,
      // which is also the signal that there is nothing to persist.
      if (next !== schema) commit(next);
    },
    [contentRecord, rawSchema, commit],
  );

  const value = useMemo(
    () => ({
      fields,
      names: fields.map((f) => f.name),
      layout,
      upsert,
      addMany,
      remove,
      reorder,
      renameGroup,
      setGroupMeta,
      contentRecord,
      setSampleValue,
    }),
    [
      fields,
      layout,
      upsert,
      addMany,
      remove,
      reorder,
      renameGroup,
      setGroupMeta,
      contentRecord,
      setSampleValue,
    ],
  );

  return (
    <ContentFieldsContext.Provider value={value}>
      {children}
    </ContentFieldsContext.Provider>
  );
};

export const useContentFields = () => {
  const context = useContext(ContentFieldsContext);
  if (!context) {
    throw new Error("`useContentFields()` must be in <ContentFieldsProvider />");
  }
  return context;
};
