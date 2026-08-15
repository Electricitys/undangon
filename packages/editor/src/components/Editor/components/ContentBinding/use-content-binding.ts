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
import { contentFieldNameFromPath } from "../../../../plugins/ContentFields/repeat-blocks";
import {
  COLLECTION_SOURCE_TRAIT,
  isCollection,
} from "../../../../blocks/collection-item";

/**
 * Traits that can carry a binding, and how each is written.
 *
 * `collection` is the odd one: it does not live on a prop at all, but on the
 * `dataResolver.dataSource` of a repeater. It is here rather than behind a bespoke
 * dropdown so there is **one** way to express "this comes from a data source" — the same
 * button, the same picker, the same list of real paths. A parallel control listing only
 * content fields could never offer any other source, and two affordances for one concept
 * is the drift this codebase keeps being bitten by.
 */
export type BindableTrait = "content" | "src" | "collection";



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
    // `isCollection`, not `type === DATA_COLLECTION_TYPE`: the plain Repeat block
    // *extends* that type, so an equality check skipped it entirely — a designer who
    // pointed one at a content field was offered no columns to bind to, with nothing to
    // say why. See `blocks/collection-item.ts`.
    if (!isCollection(node)) continue;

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

  /**
   * Which kind of binding this trait carries, if any.
   *
   * The collection case is gated on the **component** as well as the trait name, so an
   * unrelated trait that happens to be called `source` never picks up a bind button.
   */
  const bindable: BindableTrait | null =
    traitName === "content" || traitName === "src"
      ? traitName
      : traitName === COLLECTION_SOURCE_TRAIT && isCollection(selected)
        ? "collection"
        : null;

  const [bound, setBound] = useState<BoundState>(null);
  const [sources, setSources] = useState<BindableSource[]>([]);
  const [contentFields, setContentFields] = useState<ContentFieldDef[]>([]);
  const [repeats, setRepeats] = useState<RepeatScope[]>([]);

  const readBound = useCallback((): BoundState => {
    if (!selected || !bindable) return null;
    // Public typed API, rather than the private `__data_values` reach-in the
    // style binding uses.
    if (bindable === "collection") {
      const resolver = (
        selected.get("dataResolver") as
          | { dataSource?: { type?: string; path?: string } }
          | undefined
      )?.dataSource;
      if (!resolver || resolver.type !== DATA_VARIABLE) return null;
      const path = resolver.path;
      if (typeof path !== "string" || !path) return null;
      return { path, label: labelForPath(path), key: bindKey({ path }) };
    }

    const resolvers = selected.dataResolverWatchers.getValueOrResolver("props");
    // The attribute fallback is for **legacy documents only**: repeat images
    // used to carry their resolver there. `normalizeProjectData` migrates those
    // on load, so this reads a shape nothing writes any more — keep it until
    // every stored project has been opened once, then delete it. Without it a
    // not-yet-migrated image would show as unbound with no way to clear it.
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
   * Text and image differ for the reasons documented above, but an image binds
   * the same way wherever it sits. There used to be a third applier here, which
   * swapped an image inside a repeat for a plain `img` because the prop binding
   * collapsed every row onto one picture. That was a symptom of
   * `ComponentImageView.updateSrc` writing into shared model state; the view is
   * fixed at source now (`plugins/DataSources/grapesjs-plugin.ts`), so the
   * special case — and the component swap, and the selection chasing it — are
   * gone.
   */
  const applyResolver = useCallback(
    (resolver: Record<string, unknown>, next: BoundState) => {
      if (!selected || !bindable) return;

      if (bindable === "collection") applyCollectionBinding(selected, resolver);
      else if (bindable === "content") applyTextBinding(selected, resolver);
      else applyImageBinding(selected, resolver);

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

    if (bindable === "collection") {
      // Back to layout mode. The block's own `change:dataResolver` handling repoints at
      // the counts source, so clearing a binding restores a working repeat rather than
      // leaving a collection pointed at nothing.
      selected.set("source", "" as never);
      setBound(null);
      editor.trigger("component:update", selected);
      return;
    }

    if (bindable === "content") {
      // A plain-string `set` is what drops the resolver listener — the same
      // mechanism that made `editable: true` unsafe while bound.
      selected.set({ content: "", editable: true } as never);
      selected.components().reset([{ type: "textnode", content: "Text" }] as never);
    } else {
      // The prop only. Writing `attributes.src` would reinstate exactly the
      // mirrored attribute whose existence unbinds the image on the next load —
      // see `updateSrc` in `plugins/DataSources/grapesjs-plugin.ts`.
      selected.set("src", "" as never);
      selected.removeAttributes("src");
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
 * Points a repeater at a data-source path.
 *
 * Unlike the other two this writes no prop: a collection iterates
 * `dataResolver.dataSource`, and GrapesJS rebuilds its rows off `change:dataResolver`.
 *
 * The **`collectionId` becomes the bound field's name**, which is not cosmetic — it is
 * what `collectEnclosingRepeats` matches on to offer that field's columns to the row's
 * children, and what a `currentItem` resolver names. Without it the rows would render and
 * nothing inside them could be bound.
 *
 * `source` is set alongside so the block's own handler knows it is bound and stops
 * treating `count` as authoritative; setting it here rather than letting the block infer
 * it keeps one writer for the whole switch.
 */
function applyCollectionBinding(cmp: Component, resolver: object) {
  const path = (resolver as { path?: string }).path ?? "";
  const fieldName = contentFieldNameFromPath(path) ?? path;

  cmp.set("source", fieldName as never);
  cmp.set("dataResolver", {
    collectionId: fieldName,
    dataSource: { type: DATA_VARIABLE, path },
  } as never);
}
