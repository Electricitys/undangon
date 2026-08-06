import { useCallback, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  ContentFieldDef,
  contentFieldPath,
  readContentFields,
} from "../../../../content-fields";

/** Traits that can carry a binding, and how each is written. */
export type BindableTrait = "content" | "src";

const DATA_VARIABLE = "data-variable";

/** One selectable field on one record of one data source. */
export type BindableField = {
  /** Full resolver path: `sourceId.recordId.fieldName`. */
  path: string;
  name: string;
  label: string;
};

/** A data source, grouped for the picker. */
export type BindableSource = {
  id: string;
  label: string;
  /** True for the reserved `content` source, which gets a flat field list. */
  isContent: boolean;
  records: { id: string; label: string; fields: BindableField[] }[];
};

type BoundState = { path: string; label: string } | null;

const RESERVED_KEYS = ["id", "__p"];

/**
 * Every field across every data source, grouped source → record → field.
 *
 * The picker previously offered only the reserved `content` source, so a designer
 * could not bind text or an image to any other data source they had created —
 * even though the style binding (`color`, `background-color`) had always walked
 * all of them.
 *
 * Fields come from the union of each record's own keys and the source's declared
 * schema, so a field that is declared but not yet filled on any record is still
 * offerable — that is the normal state of a fresh content field.
 */
const collectSources = (editor: ReturnType<typeof useEditor>): BindableSource[] =>
  editor.DataSources.getAll().map((ds) => {
    const id = String(ds.id);
    const rawSchema = (ds.get("schema") ?? {}) as Record<
      string,
      Record<string, unknown>
    >;
    const schemaKeys = Object.keys(rawSchema).filter(
      (k) => !RESERVED_KEYS.includes(k),
    );

    return {
      id,
      label: (ds.get("label") as string) || id,
      isContent: id === CONTENT_DS_ID,
      records: ds.getRecords().map((record) => {
        const recordId = String(record.id);
        const names = Array.from(
          new Set([
            ...schemaKeys,
            ...Object.keys(record.attributes ?? {}).filter(
              (k) => !RESERVED_KEYS.includes(k),
            ),
          ]),
        );

        return {
          id: recordId,
          label: recordId,
          fields: names.map((name) => ({
            path: `${id}.${recordId}.${name}`,
            name,
            label: (rawSchema[name]?.label as string) || name,
          })),
        };
      }),
    };
  });

/**
 * Binds a component's visible content to a data-source value.
 *
 * The two bindable traits need genuinely different treatment, both dictated by
 * GrapesJS internals:
 *
 * - **text `content`** — `Component.__innerHTML` returns `this.content` only when
 *   the component has no children, and a text component parsed from HTML always
 *   has a textnode child. So the children must be cleared or the binding is
 *   invisible. `editable: false` is equally mandatory: `ComponentTextView.syncContent`
 *   does `set('content', '')` after an RTE edit, and a plain-string `set` drops
 *   the resolver's listener permanently — one double-click would silently unbind.
 *
 * - **image `src`** — `ComponentImage`'s constructor copies the `src` *attribute*
 *   over the `src` *prop* on every load, and `getAttrToHTML` lets the prop win in
 *   output. Setting the attribute leaves a stale prop shadowing it; setting only
 *   the prop gets clobbered on the next load. Removing the attribute and setting
 *   the prop is the one combination that both renders live and survives a
 *   round-trip.
 *
 * Resolution itself is free: GrapesJS core watches the record and re-resolves
 * props, attributes and styles, and `toJSON()` swaps resolved values back to
 * resolver objects for storage.
 */
export function useContentBinding(traitName: string) {
  const editor = useEditor();
  const selected = editor.getSelected();

  const bindable: BindableTrait | null =
    traitName === "content" || traitName === "src" ? traitName : null;

  const [bound, setBound] = useState<BoundState>(null);
  const [sources, setSources] = useState<BindableSource[]>([]);
  const [contentFields, setContentFields] = useState<ContentFieldDef[]>([]);

  const readBound = useCallback((): BoundState => {
    if (!selected || !bindable) return null;
    // Public typed API, rather than the private `__data_values` reach-in the
    // style binding uses.
    const resolvers = selected.dataResolverWatchers.getValueOrResolver("props");
    const resolver = resolvers?.[bindable];
    if (!resolver || resolver.type !== DATA_VARIABLE) return null;

    const path = resolver.path;
    if (typeof path !== "string") return null;

    return { path, label: labelForPath(path) };
  }, [selected, bindable]);

  useEffect(() => {
    const sync = () => {
      setBound(readBound());
      setSources(collectSources(editor));
      setContentFields(readContentFields(editor.getProjectData()));
    };

    sync();
    const events =
      "component:update component:selected data data:add data:remove data:update data:path";
    editor.on(events, sync);
    return () => {
      editor.off(events, sync);
    };
  }, [editor, readBound]);

  /** Bind to a full `sourceId.recordId.fieldName` path. */
  const bind = useCallback(
    (path: string) => {
      if (!selected || !bindable) return;
      const resolver = { type: DATA_VARIABLE, path, defaultValue: "" };

      if (bindable === "content") {
        applyTextBinding(selected, resolver);
      } else {
        applyImageBinding(selected, resolver);
      }

      setBound({ path, label: labelForPath(path) });
      editor.trigger("component:update", selected);
    },
    [selected, bindable, editor],
  );

  /** Convenience for the reserved content source, which has one known record. */
  const bindContentField = useCallback(
    (fieldName: string) => bind(contentFieldPath(fieldName)),
    [bind],
  );

  const clear = useCallback(() => {
    if (!selected || !bindable) return;

    if (bindable === "content") {
      // A plain-string `set` is what drops the resolver listener — the same
      // mechanism that made `editable: true` unsafe while bound.
      selected.set({ content: "", editable: true } as never);
      selected.components().reset([{ type: "textnode", content: "Text" }] as never);
    } else {
      selected.set("src", "" as never);
      selected.addAttributes({ src: "" });
    }

    setBound(null);
    editor.trigger("component:update", selected);
  }, [selected, bindable, editor]);

  return {
    /** Whether this trait supports binding at all. */
    isBindable: bindable !== null,
    /** Current binding, or null. */
    bound,
    /** Every source → record → field, for the picker. */
    sources,
    /** The reserved content source's fields, for the flat shortcut list. */
    contentFields,
    bind,
    bindContentField,
    clear,
  };
}

/** `content.values.brideName` → `brideName`; other sources keep their full path. */
function labelForPath(path: string): string {
  const parts = path.split(".");
  if (parts.length !== 3) return path;
  const [sourceId, recordId, field] = parts as [string, string, string];
  if (sourceId === CONTENT_DS_ID && recordId === CONTENT_RECORD_ID) return field;
  return `${sourceId} · ${recordId} · ${field}`;
}

function applyTextBinding(cmp: Component, resolver: object) {
  // Children shadow `content`, so they have to go.
  cmp.components().reset([] as never);
  cmp.set({ content: resolver, editable: false } as never);
}

function applyImageBinding(cmp: Component, resolver: object) {
  cmp.removeAttributes("src");
  cmp.set("src", resolver as never);
}
