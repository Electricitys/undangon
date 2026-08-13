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
  readContentFields,
} from "../../content-fields";
import { syncRepeatBlocks } from "./repeat-blocks";
import { withSchemaDefault } from "./sample-values";
import { updateDataRecord } from "../../data-sources/update-record";

type ContentFieldsContextValue = {
  fields: ContentFieldDef[];
  /** Names already taken, so the dialog can reject duplicates. */
  names: string[];
  /** Create or replace a field definition. `name` is the identity. */
  upsert: (field: ContentFieldDef) => void;
  remove: (name: string) => void;
  move: (name: string, direction: -1 | 1) => void;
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

/** Schema keys owned by the field definition, so `remove` can drop them cleanly. */
const toSchemaEntry = (field: ContentFieldDef): Record<string, unknown> => ({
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
  // Repeater-only. Written unconditionally when present so that clearing the
  // last column persists as `fields: []` rather than leaving the previous list
  // behind — `commit` replaces the whole schema, but only with what it is given.
  ...(field.control === "repeater" && { fields: field.fields ?? [] }),
  ...(field.itemLabel && { itemLabel: field.itemLabel }),
  ...(field.minItems !== undefined && { minItems: field.minItems }),
  ...(field.maxItems !== undefined && { maxItems: field.maxItems }),
});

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
      commit({ ...rawSchema(), [field.name]: toSchemaEntry(field) });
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
   */
  const move = useCallback(
    (name: string, direction: -1 | 1) => {
      const ordered = [...fields];
      const from = ordered.findIndex((f) => f.name === name);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= ordered.length) return;

      [ordered[from], ordered[to]] = [ordered[to]!, ordered[from]!];

      const schema = rawSchema();
      ordered.forEach((field, index) => {
        const entry = schema[field.name];
        if (entry && typeof entry === "object") {
          schema[field.name] = { ...(entry as object), order: index };
        }
      });
      commit(schema);
    },
    [commit, fields, rawSchema],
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
      remove,
      move,
      contentRecord,
      setSampleValue,
    }),
    [fields, upsert, remove, move, contentRecord, setSampleValue],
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
