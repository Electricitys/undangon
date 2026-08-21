import { useCallback, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  ContentFieldDef,
  type ContentFieldControl,
  contentFieldPath,
  editorContentFields,
} from "../../../../content-fields";
import {
  FORMAT_RESOLVER_KEY,
  isValueFormatSpec,
  type ValueFormatSpec,
} from "../../../../datetime/format-naive";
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
export type BindableTrait = "content" | "src" | "href" | "collection";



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
  /**
   * The declared control, where one is known.
   *
   * Present for a **repeat column**, because a column's definition is not
   * reachable any other way once a binding is only `{collectionId, path}` — and
   * `describeBinding` needs it to decide whether to offer a date format. Absent
   * for a plain data-source field, whose `records` carry no schema at all.
   */
  control?: ContentFieldControl;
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
  /**
   * The bound field's `control`, resolved from the schema rather than guessed
   * from the value.
   *
   * The picker needs it to know whether to offer a *format* at all: only a `date`
   * or `datetime` field has a stored form that differs from what a guest should
   * read. Nothing else in the hook needed it before, which is why `BoundState`
   * carried only the path.
   */
  control?: ContentFieldControl;
  /** The display format on this binding, if the designer has chosen one. */
  format?: ValueFormatSpec;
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
        // Carried so a bound column can be traced back to its declaration — the
        // format picker asks "is this a date?" and a bare column name cannot say.
        control: sub.control,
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
    traitName === "content" || traitName === "src" || traitName === "href"
      ? traitName
      : traitName === COLLECTION_SOURCE_TRAIT && isCollection(selected)
        ? "collection"
        : null;

  const [bound, setBound] = useState<BoundState>(null);
  const [sources, setSources] = useState<BindableSource[]>([]);
  const [contentFields, setContentFields] = useState<ContentFieldDef[]>([]);
  const [repeats, setRepeats] = useState<RepeatScope[]>([]);

  /**
   * The current binding, described.
   *
   * ⚠️ **Takes `fields` and `scopes` as arguments; it must not close over the
   * state.** `describeBinding` needs both to resolve a bound path back to its
   * declaration, and the obvious way to give it them — adding `contentFields` and
   * `repeats` to this callback's deps — is an **unbounded render loop**: the
   * subscribing effect below depends on this callback, and its own `sync()` sets
   * both states to a *fresh array* every call (`editorContentFields` and
   * `collectEnclosingRepeats` each build a new one). New arrays → new callback
   * identity → the effect re-arms → it syncs again. This hook is mounted once per
   * rendered trait row, so selecting anything started three to seven copies of it.
   * Measured: `render()` never returned.
   *
   * Passing them in also fixes a second, quieter fault. `sync()` calls this
   * *before* `setContentFields`/`setRepeats`, so a closed-over version always read
   * the **previous** pass's values — the format picker was one render late, and on
   * the first sync had no `control` at all. The loop was accidentally papering
   * over that.
   */
  const readBound = useCallback(
    (fields: ContentFieldDef[], scopes: RepeatScope[]): BoundState => {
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
      const attributeResolvers =
        selected.dataResolverWatchers.getValueOrResolver("attributes");

      /**
       * `href` lives in **attributes**, not props — `ComponentLink`'s traits are
       * all attribute traits, and there is no `href` prop to shadow it the way
       * `ComponentImage` shadows `src`. GrapesJS resolves attribute resolvers
       * natively (`getValueOrResolver('attributes', …)` is what `getAttrToHTML`,
       * `toJSON` and `updateAttributes` all read), so this needs no applier
       * cleverness — only a read from the right bag.
       */
      if (bindable === "href") {
        const attrResolver = attributeResolvers?.href as
          | Record<string, unknown>
          | undefined;
        if (!attrResolver || attrResolver.type !== DATA_VARIABLE) return null;
        const attrPath = attrResolver.path;
        if (typeof attrPath !== "string" || !attrPath) return null;
        return {
          path: attrPath,
          label: labelForPath(attrPath),
          key: bindKey({ path: attrPath }),
        };
      }
      // The attribute fallback is for **legacy documents only**: repeat images
      // used to carry their resolver there. `normalizeProjectData` migrates those
      // on load, so this reads a shape nothing writes any more — keep it until
      // every stored project has been opened once, then delete it. Without it a
      // not-yet-migrated image would show as unbound with no way to clear it.
      const resolver =
        resolvers?.[bindable] ??
        (bindable === "src"
          ? (attributeResolvers?.src as Record<string, unknown> | undefined)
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
        ...describeBinding(resolver, path, collectionId, fields, scopes),
      };
    },
    [selected, bindable],
  );

  useEffect(() => {
    const sync = () => {
      // ⚠️ Not `readContentFields(editor.getProjectData())`. This hook is mounted
      // **once per rendered trait field**, and it syncs on `data:path` — which a
      // Sample-mode keystroke fires — so the O(document) serialisation was paid
      // three to seven times per write. [ADR 0033].
      const fields = editorContentFields(editor);
      const scopes = collectEnclosingRepeats(editor.getSelected(), fields);

      setBound(readBound(fields, scopes));
      setSources(collectSources(editor));
      /**
       * Compared before storing, for the reason `ContentFields/provider.tsx` gives:
       * both readers build a fresh array every call, and the overwhelmingly common
       * event here is a *sample value* write, which changes no definition at all.
       * Without the guard every keystroke re-rendered every trait row.
       */
      setContentFields((current) => (sameList(current, fields) ? current : fields));
      setRepeats((current) => (sameList(current, scopes) ? current : scopes));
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
      else if (bindable === "href") applyLinkBinding(selected, resolver);
      else applyImageBinding(selected, resolver);

      setBound(next);
      editor.trigger("component:update", selected);
    },
    [selected, bindable, editor],
  );

  /**
   * Change how this binding's value reads, without touching what it points at.
   *
   * `null` clears the format and the value goes back to rendering raw.
   *
   * ## Rewrite the resolver, do not mutate it
   *
   * The resolver read back from `getValueOrResolver` is the live
   * `DataVariable.toJSON()` output. Mutating that object writes nothing — the
   * component's prop holds the **resolved string**, and the resolver lives inside
   * the watcher. So the format is applied by re-running the ordinary bind: same
   * path, same collection, one extra key. `applyTextBinding` then does what it
   * always does, and the watcher rebuilds its listener around the new props.
   *
   * ## ⚠️ `content` only
   *
   * This is the write-side guard that keeps a format off a value a **script**
   * consumes. `plugins/Countdown` binds `eventDate` into a `data-target-at`
   * attribute and parses it with `naiveToEpoch`; `plugins/Agenda` does the same.
   * `plugins/ValueFormat` cannot reach an attribute by construction, and this
   * makes sure nothing writes a format there in the first place — belt and
   * braces, because the two guards fail differently. [ADR 0034].
   */
  const setFormat = useCallback(
    (format: ValueFormatSpec | null) => {
      if (!selected || bindable !== "content" || !bound) return;

      const resolver: Record<string, unknown> = {
        type: DATA_VARIABLE,
        path: bound.path,
        defaultValue: "",
        ...(bound.collectionId && {
          collectionId: bound.collectionId,
          variableType: bound.variableType ?? "currentItem",
        }),
        ...(format ? { [FORMAT_RESOLVER_KEY]: format } : {}),
      };

      applyTextBinding(selected, resolver);
      setBound({ ...bound, format: format ?? undefined });
      editor.trigger("component:update", selected);
    },
    [selected, bindable, bound, editor],
  );

  /**
   * The value this binding currently resolves to, for the picker's preview.
   *
   * A format is chosen by **looking at the answer**, not by knowing that `DD`
   * means a zero-padded day — so every preset row renders the real value. Read
   * from the record rather than from the component, because the component's prop
   * holds the value already formatted by whatever the current choice is, and
   * previewing a format applied to an already-formatted string is nonsense.
   *
   * A repeat column previews the **first** row: it is the one on screen at the top
   * of the list, and every row shares the format anyway.
   */
  const previewValue = useCallback((): string => {
    if (!bound) return "";

    if (bound.collectionId) {
      const rows = editor.DataSources.get(CONTENT_DS_ID)
        ?.getRecord(CONTENT_RECORD_ID)
        ?.get(bound.collectionId) as Record<string, unknown>[] | undefined;
      const cell = Array.isArray(rows) ? rows[0]?.[bound.path] : undefined;
      return typeof cell === "string" ? cell : "";
    }

    const value = editor.DataSources.getValue(bound.path, "");
    return typeof value === "string" ? value : "";
  }, [editor, bound]);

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

    if (bindable === "href") {
      selected.removeAttributes("href");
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
    /**
     * Whether a **format** can be set on this binding.
     *
     * `setFormat` refuses anything but `content` (a format on a script-consumed
     * attribute breaks the block that parses it), and the UI needs to know that
     * *before* rendering a control. It previously only checked the bound field's
     * control, so binding an image's `src` to a date field drew a full format
     * picker whose every click was silently inert.
     */
    isFormattable: bindable === "content",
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
    /**
     * Change the display format of the current binding. A no-op unless this is a
     * `content` binding — see the note on the callback.
     */
    setFormat,
    /** What the binding resolves to right now, for previewing a format choice. */
    previewValue,
  };
}

/**
 * Whether two reads describe the same list.
 *
 * The same guard, and the same argument, as `sameFields` in
 * `ContentFields/provider.tsx`: `JSON.stringify` rather than a hand-written deep
 * compare, because a field carries a repeater's nested columns so shallow is not
 * enough, and the values are small and produced key-ordered by one producer. A
 * false negative costs one re-render; a false positive would freeze the panel, and
 * identical serialisations of the same producer's output cannot give one.
 *
 * Not shared with the provider's copy on purpose — this one is generic over two
 * different element types, and merging them would mean a type parameter for no
 * behavioural gain.
 */
const sameList = <T,>(a: T[], b: T[]): boolean =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/**
 * The two things a bound state needs beyond its path: what kind of field it is,
 * and how it is currently formatted.
 *
 * `control` is resolved from the **schema**, not inferred from the value, because
 * a value can be absent (an unanswered field) or misleading (a text field holding
 * something date-shaped) and the picker must not offer a date format on either.
 *
 * Two lookups, because a binding is one of two shapes:
 * - a **content field** — `content.values.<name>`, so `contentFieldNameFromPath`
 *   gives the name and `contentFields` gives the definition;
 * - a **repeat column** — a bare column name scoped by `collectionId`, which is
 *   why `repeats` is searched by collection first. A column called `startAt` in
 *   two different repeats is two different fields.
 *
 * Returns a partial rather than throwing or defaulting: an unresolvable path is a
 * normal state (a field deleted after being bound), and the caller shows the
 * binding with no format control rather than nothing at all.
 */
function describeBinding(
  resolver: Record<string, unknown>,
  path: string,
  collectionId: string | undefined,
  contentFields: ContentFieldDef[],
  repeats: RepeatScope[],
): { control?: ContentFieldControl; format?: ValueFormatSpec } {
  const spec = resolver[FORMAT_RESOLVER_KEY];
  const format = isValueFormatSpec(spec) ? spec : undefined;

  const control = collectionId
    ? repeats
        .find((repeat) => repeat.collectionId === collectionId)
        ?.fields.find((column) => column.path === path)?.control
    : contentFields.find(
        (field) => field.name === contentFieldNameFromPath(path),
      )?.control;

  return { ...(control && { control }), ...(format && { format }) };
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
 * Binds a link's `href`.
 *
 * The simplest of the four, and deliberately so: `href` is an ordinary attribute
 * with no prop mirroring it, so there is no `ComponentImage`-style dance to do —
 * write the resolver into `attributes` and GrapesJS resolves it on every render,
 * on `getAttrToHTML`, and swaps it back to a resolver object in `toJSON()`.
 *
 * The value is **not** sanitised here. It cannot be: what is stored is a resolver,
 * not a URL, and the URL only exists once the record is read. `plugins/Link`
 * sanitises in `getAttrToHTML` instead, which is the last point before the markup
 * reaches a browser and therefore the only place that catches a value a customer
 * types into the bound field later.
 */
function applyLinkBinding(cmp: Component, resolver: object) {
  cmp.addAttributes({ href: resolver } as never);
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
