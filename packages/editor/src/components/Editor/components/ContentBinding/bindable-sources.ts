import type { Component, Editor } from "grapesjs";
import type { ContentFieldControl } from "../../../../content-fields";
import { REPEAT_DS_ID } from "../../../../data-sources/reserved";
import { CONTENT_DS_ID, type ContentFieldDef } from "../../../../content-fields";
import { isCollection } from "../../../../blocks/collection-item";
import { contentFieldNameFromPath } from "../../../../plugins/ContentFields/repeat-blocks";

/**
 * The bindable-field vocabulary, shared by the two pickers.
 *
 * Extracted from `use-content-binding.ts` when the **style** binding turned out to
 * be enumerating fields a different way and getting a different — wrong — answer.
 * It read each record's own `attributes` keys, and content fields live in the
 * reserved source's `schema`: that record is created empty and only ever gains keys
 * for fields carrying a `default` or a typed sample value. So a freshly declared
 * field was invisible to the style picker while being the first thing in the trait
 * picker. One implementation, one answer.
 */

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
  /** The declared control, where one is known. */
  control?: ContentFieldControl;
};

/** A data source, grouped for the picker. */
export type BindableSource = {
  id: string;
  label: string;
  /** True for the reserved `content` source, which gets a flat field list. */
  isContent: boolean;
  records: { id: string; label: string; fields: BindableField[] }[];
};

/**
 * How a binding is identified for display purposes. A column binding has no
 * source or record in its path, so `path` alone cannot tell `caption` on one
 * repeat from `caption` on another.
 */
export const bindKey = (r: {
  collectionId?: string;
  variableType?: string;
  path?: string;
}): string =>
  `${r.collectionId ?? ""}::${r.variableType ?? ""}::${r.path ?? ""}`;

const RESERVED_KEYS = ["id", "__p"];

/**
 * Every field across every data source, grouped source → record → field.
 *
 * Fields come from the union of each record's own keys and the source's declared
 * schema, so a field that is declared but not yet filled on any record is still
 * offerable — that is the normal state of a fresh content field.
 *
 * ⚠️ **`repeat` is excluded.** It is a reserved source holding nothing but lengths
 * (`n1 … n12`, one array of that many empty objects each) so an unbound repeater has
 * an array to point at. Its keys are real record keys, so both pickers used to offer
 * twelve entries called `n1`-`n12` — bindable, meaningless, and directly above the
 * fields a designer actually wanted.
 */
export const collectSources = (editor: Editor): BindableSource[] =>
  editor.DataSources.getAll()
    .filter((ds) => String(ds.id) !== REPEAT_DS_ID)
    .map((ds) => {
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
export const collectEnclosingRepeats = (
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
 * Whether two lists are the same by value.
 *
 * Both pickers hold their field and repeat lists in state, and the overwhelmingly
 * common event that re-runs the read is a *sample value* write, which changes no
 * definition at all. Without this guard every keystroke re-renders every row of the
 * panel — and in the trait panel, which mounts one hook per rendered row, that was
 * an unbounded loop. [ADR 0033]
 */
export const sameList = <T,>(a: T[], b: T[]): boolean =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

/**
 * Every component a binding written on this one has to reach.
 *
 * ⚠️ **The flip side of the per-row mechanism**, and it cost a measurement to find.
 * A resolver inside `attributes` makes `attributes` a per-instance symbol override —
 * which is exactly what lets each rendered row resolve its own value. It also means
 * a write to `attributes` on one row **does not propagate to its siblings**. Measured
 * in the editor: clearing a bound `background-color` from the first swatch left rows
 * two and three still carrying the marker *and* still painted.
 *
 * A designer clicks a rendered row, never the template, so the fix is to fan the
 * write out: the symbol **main** (which is what gets saved, and what a later row
 * clones from) plus every existing **instance** (so the canvas agrees immediately,
 * with no collection rebuild).
 *
 * Returns just the component when it is not part of a symbol at all — the ordinary
 * case outside a repeat.
 */
export const bindTargets = (editor: Editor, component: Component): Component[] => {
  const info = editor.Components.getSymbolInfo(component);
  if (!info?.isSymbol) return [component];

  const targets = new Set<Component>([component]);
  if (info.main) targets.add(info.main);
  for (const instance of info.instances ?? []) targets.add(instance);
  return [...targets];
};
