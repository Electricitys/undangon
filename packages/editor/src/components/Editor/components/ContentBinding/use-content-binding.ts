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
import {
  contentFieldNameFromPath,
  DATA_COLLECTION_TYPE,
} from "../../../../plugins/ContentFields/repeat-blocks";

/** Traits that can carry a binding, and how each is written. */
export type BindableTrait = "content" | "src";

const DATA_VARIABLE = "data-variable";

/** One selectable field on one record of one data source. */
export type BindableField = {
  /**
   * Full resolver path `sourceId.recordId.fieldName` — or, inside a repeat, the
   * bare column name, which resolves against the row rather than the root.
   */
  path: string;
  name: string;
  label: string;
  /** Set only for a column of an enclosing repeat. */
  collectionId?: string;
  variableType?: "currentItem";
  /** Identity, for comparing a picker entry against the current binding. */
  key: string;
};

/**
 * A repeat the selected component sits inside, and the columns it offers.
 *
 * One entry per enclosing `data-collection`, innermost first — which is the
 * order a designer means when they say "this row".
 */
export type RepeatScope = {
  collectionId: string;
  /** The repeatable field's label, or the raw id if it is not one of ours. */
  label: string;
  fields: BindableField[];
};

/**
 * How a binding is identified for display purposes. A column binding has no
 * source or record in its path, so `path` alone cannot tell `caption` on one
 * repeat from `caption` on another.
 */
const bindKey = (r: {
  collectionId?: string;
  variableType?: string;
  path?: string;
}): string => `${r.collectionId ?? ""}::${r.variableType ?? ""}::${r.path ?? ""}`;

/** A data source, grouped for the picker. */
export type BindableSource = {
  id: string;
  label: string;
  /** True for the reserved `content` source, which gets a flat field list. */
  isContent: boolean;
  records: { id: string; label: string; fields: BindableField[] }[];
};

type BoundState = {
  path: string;
  label: string;
  key: string;
  collectionId?: string;
  variableType?: string;
} | null;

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
          fields: names.map((name) => {
            const path = `${id}.${recordId}.${name}`;
            return {
              path,
              name,
              label: (rawSchema[name]?.label as string) || name,
              key: bindKey({ path }),
            };
          }),
        };
      }),
    };
  });

/**
 * The repeats the selection sits inside, innermost first.
 *
 * Walks **ancestors** rather than a collection's children, because the selected
 * component can be nested arbitrarily deep inside the row template — a caption
 * inside a figure inside the item is the normal case, not the exotic one.
 *
 * A `collectionId` already seen higher up is skipped: GrapesJS refuses a nested
 * duplicate id and logs an error, so offering it would only produce a binding
 * that never resolves. A collection pointing at something other than a content
 * field yields no columns rather than a guess — v1 stays narrow.
 */
const collectEnclosingRepeats = (
  selected: Component | undefined,
  contentFields: ContentFieldDef[],
): RepeatScope[] => {
  const scopes: RepeatScope[] = [];

  for (let node = selected?.parent(); node; node = node.parent()) {
    if (node.get("type") !== DATA_COLLECTION_TYPE) continue;

    const resolver = node.get("dataResolver") as
      | { collectionId?: string; dataSource?: { path?: string } }
      | undefined;
    const collectionId = resolver?.collectionId;
    if (!collectionId) continue;
    if (scopes.some((scope) => scope.collectionId === collectionId)) continue;

    const fieldName = contentFieldNameFromPath(resolver?.dataSource?.path);
    const field = contentFields.find(
      (candidate) =>
        candidate.name === fieldName && candidate.control === "repeater",
    );

    scopes.push({
      collectionId,
      label: field?.label ?? collectionId,
      fields: (field?.fields ?? []).map((sub) => ({
        path: sub.name,
        name: sub.name,
        label: sub.label,
        collectionId,
        variableType: "currentItem" as const,
        key: bindKey({
          collectionId,
          variableType: "currentItem",
          path: sub.name,
        }),
      })),
    });
  }

  return scopes;
};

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
  const [repeats, setRepeats] = useState<RepeatScope[]>([]);

  const readBound = useCallback((): BoundState => {
    if (!selected || !bindable) return null;
    // Public typed API, rather than the private `__data_values` reach-in the
    // style binding uses.
    const resolvers = selected.dataResolverWatchers.getValueOrResolver("props");
    // An image inside a repeat carries its resolver in the **attribute** rather
    // than the prop (see `applyRepeatImageBinding`), so both places have to be
    // read or the picker shows a bound image as unbound and offers no way to clear it.
    const resolver =
      resolvers?.[bindable] ??
      (bindable === "src"
        ? (selected.dataResolverWatchers.getValueOrResolver("attributes")?.src as
            | Record<string, unknown>
            | undefined)
        : undefined);
    if (!resolver || resolver.type !== DATA_VARIABLE) return null;

    const collectionId = resolver.collectionId as string | undefined;
    const variableType = resolver.variableType as string | undefined;
    const path = resolver.path;
    // A column binding always has a path; some collection variables
    // (`currentIndex`, `totalItems`) legitimately have none. Neither is
    // offerable in this build, but reading one must not throw.
    if (typeof path !== "string") {
      return collectionId
        ? {
            path: "",
            label: variableType ?? collectionId,
            key: bindKey({ collectionId, variableType }),
            collectionId,
            variableType,
          }
        : null;
    }

    return {
      path,
      label: collectionId ? path : labelForPath(path),
      key: bindKey({ collectionId, variableType, path }),
      ...(collectionId && { collectionId, variableType }),
    };
  }, [selected, bindable]);

  useEffect(() => {
    const sync = () => {
      const fields = readContentFields(editor.getProjectData());
      setBound(readBound());
      setSources(collectSources(editor));
      setContentFields(fields);
      setRepeats(collectEnclosingRepeats(editor.getSelected(), fields));
    };

    sync();
    const events =
      "component:update component:selected data data:add data:remove data:update data:path";
    editor.on(events, sync);
    return () => {
      editor.off(events, sync);
    };
  }, [editor, readBound]);

  /**
   * Writes a resolver onto the selected component's bindable trait.
   *
   * The appliers differ for reasons documented above. Text is the same either way.
   * An **image inside a repeat needs a different shape entirely** — the prop
   * binding every other image uses is actively broken there, so a third applier
   * exists rather than a flag.
   */
  const applyResolver = useCallback(
    (resolver: Record<string, unknown>, next: BoundState, inRepeat: boolean) => {
      if (!selected || !bindable) return;

      if (bindable === "content") {
        applyTextBinding(selected, resolver);
      } else if (inRepeat) {
        applyRepeatImageBinding(selected, resolver);
      } else {
        applyImageBinding(selected, resolver);
      }

      setBound(next);
      editor.trigger("component:update", selected);
    },
    [selected, bindable, editor],
  );

  /** Bind to a full `sourceId.recordId.fieldName` path, resolved against root data. */
  const bind = useCallback(
    (path: string) =>
      applyResolver(
        { type: DATA_VARIABLE, path, defaultValue: "" },
        { path, label: labelForPath(path), key: bindKey({ path }) },
        false,
      ),
    [applyResolver],
  );

  /**
   * Bind to a column of the row currently being rendered by an enclosing repeat.
   *
   * `path` is the bare column name: resolution goes through
   * `getValue("currentItem.<path>", …)` against the collection's per-row state,
   * not against the project's data sources.
   */
  const bindInRepeat = useCallback(
    (collectionId: string, path: string) =>
      applyResolver(
        {
          type: DATA_VARIABLE,
          collectionId,
          variableType: "currentItem",
          path,
          defaultValue: "",
        },
        {
          path,
          label: path,
          collectionId,
          variableType: "currentItem",
          key: bindKey({ collectionId, variableType: "currentItem", path }),
        },
        true,
      ),
    [applyResolver],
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
      // Both places, because a repeat-column image holds its resolver in the
      // attribute while every other bound image holds it in the prop.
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
    /** Enclosing repeats and their columns, innermost first. Empty outside one. */
    repeats,
    bind,
    bindContentField,
    bindInRepeat,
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

/**
 * The same binding, for an image **inside a repeat** — where the shape above is
 * actively wrong.
 *
 * `ComponentImageView.updateSrc` writes the *resolved* src into the model's
 * `attributes`. A repeat's rows are symbol instances that override only `locked`,
 * `layerable` and `__data_values`, so `attributes` is shared: every row resolves
 * its own src, writes it to the same place, and the last one wins. The designer
 * sees one picture repeated. Measured:
 *
 * ```
 * per-instance getSrcResult() : ['/a.jpg', '/b.jpg', '/c.jpg']
 * attributes after the view   : ['/c.jpg', '/c.jpg', '/c.jpg']
 * ```
 *
 * It hides in `getHtml()` — `getAttrToHTML` lets the prop win in output, so the
 * published page is correct and only the canvas is wrong. And the resolved string
 * is *saved* into `attributes.src`, which the next load copies over the prop.
 *
 * Binding the attribute on a `type: "image"` does not help; `updateSrc` overwrites
 * it. The view is the problem, so the component is replaced with a plain `img`
 * that has no such view, carrying the resolver in its `src` attribute — resolved
 * per instance through `__data_values`, which *is* overridden per instance.
 * Classes and the remaining attributes are carried over so styling survives.
 */
function applyRepeatImageBinding(cmp: Component, resolver: object) {
  if (cmp.get("type") !== "image") {
    // Already a plain node — just move the resolver onto the attribute.
    cmp.set("src", "" as never);
    cmp.addAttributes({ src: resolver as never });
    return;
  }

  const attributes = { ...cmp.getAttributes() } as Record<string, unknown>;
  delete attributes.src;
  // GrapesJS mints a fresh id for the replacement; keeping the old one would
  // duplicate it against whatever still references it.
  delete attributes.id;

  cmp.replaceWith({
    tagName: "img",
    type: "default",
    classes: cmp.getClasses(),
    attributes: { ...attributes, src: resolver },
  } as never);
}
