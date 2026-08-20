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
  CONTENT_RECORD_ID,
  ContentFieldDef,
  contentFieldToSchemaEntry,
  normalizeRepeaterValue,
  readContentFields,
  repeaterRowDefaults,
} from "../../content-fields";
import { syncRepeatBlocks } from "./repeat-blocks";
import type { FieldPlacement } from "./reorder";
import { withSchemaDefault } from "./sample-values";
import { updateDataRecord } from "../../data-sources/update-record";

type ContentFieldsContextValue = {
  fields: ContentFieldDef[];
  /** Names already taken, so the dialog can reject duplicates. */
  names: string[];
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
   */
  setSampleValue: (name: string, value: unknown) => void;
};

const ContentFieldsContext = createContext<ContentFieldsContextValue | null>(null);

/**
 * Read/write access to the designer's content field definitions, which live on
 * the reserved `content` data source's `schema` (see `../../content-fields`).
 *
 * Ensures the source exists on mount, so the panel works on a template authored
 * before this feature — and so the customer's answers have somewhere to land.
 */
export const ContentFieldsProvider: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();
  const [fields, setFields] = useState<ContentFieldDef[]>([]);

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
    const sync = () => setFields(readContentFields(editor.getProjectData()));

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
    syncRepeatBlocks(editor, readContentFields(editor.getProjectData()));
    // `repeatSignature` rather than `fields`: see above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    (name: string, value: unknown) => {
      const record = contentRecord();
      // The canvas first, so the designer sees the change immediately even if the
      // schema write is the slower half.
      if (record) updateDataRecord(record, { [name]: value });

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
      upsert,
      addMany,
      remove,
      reorder,
      contentRecord,
      setSampleValue,
    }),
    [fields, upsert, addMany, remove, reorder, contentRecord, setSampleValue],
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
