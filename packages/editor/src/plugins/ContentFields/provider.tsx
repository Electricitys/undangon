"use client";

import { useEditorMaybe } from "@grapesjs/react";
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

type ContentFieldsContextValue = {
  fields: ContentFieldDef[];
  /** Names already taken, so the dialog can reject duplicates. */
  names: string[];
  /** Create or replace a field definition. `name` is the identity. */
  upsert: (field: ContentFieldDef) => void;
  remove: (name: string) => void;
  move: (name: string, direction: -1 | 1) => void;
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

  const value = useMemo(
    () => ({ fields, names: fields.map((f) => f.name), upsert, remove, move }),
    [fields, upsert, remove, move],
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
