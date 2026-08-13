/**
 * Putting a repeatable field on the canvas.
 *
 * A repeat is GrapesJS' own `data-collection`: it points at an array and renders
 * its single `data-collection-item` child once per row. Nothing here is a custom
 * component type — the library registers both types in `DomComponents`' own
 * constructor, so they survive a headless render with zero plugins loaded, which
 * is why the published page needs no runtime script.
 *
 * ## One Blocks entry per field, pre-bound — not one generic "Repeater"
 *
 * The obvious design is a single Repeater block plus a trait to choose which
 * field it iterates. Two things make it the wrong one:
 *
 * - `ComponentDataCollection`'s constructor forces `droppable: false` on itself,
 *   overriding whatever the definition asks for. A designer who drags in an
 *   empty repeater and tries to drop anything onto it is refused, and has to
 *   discover that the *inner* item is the real target. Shipping the item
 *   pre-populated removes the whole class of confusion.
 * - The trait's options would have to be recomputed per selection against the
 *   live field list, and there is no `Traits.addType` registry in this codebase
 *   — `trait-property-field.tsx` is a hand-rolled switch. That is real plumbing
 *   to reach parity with a label a designer reads once.
 *
 * Entries are registered at runtime from the current field list, so they follow
 * the designer's edits and nothing about them is persisted.
 *
 * ## `collectionId` is the field's own name
 *
 * Deterministic, self-documenting in the saved JSON, and it makes the
 * ancestor→columns lookup in `use-content-binding.ts` a plain `find`. Sibling
 * repeats over one field are safe: GrapesJS' duplicate check inspects only the
 * *ancestor* state map, so two galleries side by side do not collide.
 *
 * ## Style the item by its class, never by its id
 *
 * The `srg-repeat-item` class is load-bearing, not decoration. Measured across a
 * save → reload → save cycle:
 *
 * | rule shape on the item | N=1 | N≥2                                  |
 * |------------------------|-----|--------------------------------------|
 * | `selectorsAdd`         | ok  | wiped — `core:component-style-clear` |
 * | `#id`                  | ok  | cloned to `#id-2`, `#id-3`, … each save |
 * | **class**              | ok  | **stable, one rule**                 |
 *
 * A real class is the only shape that survives, because the clones carry it for
 * free and nothing rewrites it.
 */

import type { Editor } from "grapesjs";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentFieldPath,
  type ContentFieldDef,
  type ContentSubFieldDef,
} from "../../content-fields";

export const DATA_COLLECTION_TYPE = "data-collection";
export const DATA_COLLECTION_ITEM_TYPE = "data-collection-item";
const DATA_VARIABLE_TYPE = "data-variable";

/** Prefix for the Blocks-panel entries this module owns, so it can clean up. */
export const REPEAT_BLOCK_PREFIX = "srg-repeat-";

export const repeatBlockId = (fieldName: string): string =>
  `${REPEAT_BLOCK_PREFIX}${fieldName}`;

/** The class every repeat item carries. See the styling note above. */
export const REPEAT_ITEM_CLASS = "srg-repeat-item";
export const REPEAT_CLASS = "srg-repeat";

/** A resolver for one column of the row currently being rendered. */
export const repeatVariable = (collectionId: string, path: string) => ({
  type: DATA_VARIABLE_TYPE,
  collectionId,
  variableType: "currentItem",
  path,
  defaultValue: "",
});

/**
 * `content.values.gallery` → `gallery`, for a path that names a content field.
 * Anything else — another data source, a malformed path — yields `undefined`.
 */
export const contentFieldNameFromPath = (path: unknown): string | undefined => {
  if (typeof path !== "string") return undefined;
  const parts = path.split(".");
  return parts.length === 3 &&
    parts[0] === CONTENT_DS_ID &&
    parts[1] === CONTENT_RECORD_ID
    ? parts[2]
    : undefined;
};

/**
 * A starter element for one column, bound to it.
 *
 * The text node holds the usual invariant by construction: no children and
 * `editable: false`, so `__innerHTML` returns `content` and the RTE's
 * `syncContent` cannot drop the resolver on a double-click.
 *
 * ## An image column is **not** `type: "image"`, and that is not an oversight
 *
 * Everywhere else a bound image is a `type: "image"` whose `src` **prop** carries
 * the resolver (`applyImageBinding`). Inside a repeat that shape is broken, in two
 * ways that were measured rather than guessed:
 *
 * `ComponentImageView.updateSrc` does `model.addAttributes({ src:
 * model.getSrcResult() })` — the view writes the *resolved* string into the
 * model's **attributes**. The collection's rows are symbol instances, and it
 * overrides only `locked`, `layerable` and `__data_values` per instance
 * (`setCollectionStateMapAndPropagate`), so `attributes` is **shared**. Each row
 * resolves its own src correctly and then writes it to the same place, so the last
 * one wins:
 *
 * ```
 * per-instance getSrcResult() : ['/a.jpg', '/b.jpg', '/c.jpg']
 * attributes after the view   : ['/c.jpg', '/c.jpg', '/c.jpg']   ← every row, one picture
 * ```
 *
 * It is invisible in `getHtml()`, because `getAttrToHTML` lets the prop win in
 * *output* — so the published page is right and only the canvas is wrong, which is
 * exactly how it gets shipped. Worse, that resolved string is **saved**
 * (`attributes: { src: "/c.jpg" }`), and on the next load `ComponentImage`'s
 * constructor copies the attribute over the prop — the documented clobber.
 *
 * Binding the *attribute* on a `type: "image"` fixes nothing: `updateSrc` then
 * overwrites the resolver with whatever the empty prop resolves to. The view is
 * the problem, so the fix is to not have one — a plain `img` with the resolver in
 * its `src` attribute. Each instance resolves through its own `__data_values`,
 * which *is* overridden per instance, and the saved node keeps the resolver.
 *
 * What is given up: double-clicking the image no longer opens the asset manager.
 * That is correct rather than a loss — the image comes from the row's data, chosen
 * in the Sample tab or the customer's form, so replacing it with a static file
 * would only break the binding.
 */
const columnDefinition = (
  collectionId: string,
  sub: ContentSubFieldDef,
): Record<string, unknown> => {
  if (sub.control === "image") {
    return {
      tagName: "img",
      // Explicitly `default`: a `ComponentImage` view is what breaks this. See above.
      type: "default",
      attributes: { src: repeatVariable(collectionId, sub.name) },
    };
  }

  return {
    type: "text",
    editable: false,
    content: repeatVariable(collectionId, sub.name),
  };
};

/**
 * The component definition a Blocks entry drops onto the canvas.
 *
 * Definition objects, never an HTML string — a string `components` is parsed
 * through `DOMParser`, which does not exist in Node, so it renders in the canvas
 * and 500s the published page. `assertNoHtmlStrings` enforces this on the way
 * out; authoring it correctly is how it never gets there.
 */
export const repeatCollectionDefinition = (
  field: ContentFieldDef,
): Record<string, unknown> => {
  const collectionId = field.name;
  const columns = field.fields ?? [];

  return {
    type: DATA_COLLECTION_TYPE,
    name: `Repeat: ${field.label}`,
    attributes: { class: [REPEAT_CLASS] },
    dataResolver: {
      collectionId,
      dataSource: {
        type: DATA_VARIABLE_TYPE,
        path: contentFieldPath(field.name),
      },
    },
    components: [
      {
        type: DATA_COLLECTION_ITEM_TYPE,
        attributes: { class: [REPEAT_ITEM_CLASS] },
        // A repeater with no columns yet is legal — a designer mid-edit — and
        // gets an empty item rather than nothing, so the drop still lands
        // somewhere they can see and style.
        components: columns.map((sub) => columnDefinition(collectionId, sub)),
      },
    ],
  };
};

/**
 * Brings the Blocks panel in line with the current field list.
 *
 * Called from the provider on every field change, so a designer who adds a
 * column sees the block that drops it update immediately.
 *
 * **Remove-then-add, every entry, every time.** `BlockManager.add` is not an
 * upsert — given an id that already exists it keeps the existing block and the
 * new props are dropped. Adding only the missing ones would therefore leave a
 * relabelled field showing its old name, and, far worse, leave a re-columned
 * field dropping its *old* definition: the block would insert bindings to
 * columns the designer had already removed, which resolve to nothing and render
 * blank. Rebuilding is cheap — these entries are runtime-only and never
 * persisted.
 */
export const syncRepeatBlocks = (
  editor: Editor,
  fields: ContentFieldDef[],
): void => {
  const blocks = editor.BlockManager;

  for (const block of [...blocks.getAll().models]) {
    const id = String(block.getId());
    if (id.startsWith(REPEAT_BLOCK_PREFIX)) blocks.remove(id);
  }

  for (const field of fields) {
    if (field.control !== "repeater") continue;
    blocks.add(repeatBlockId(field.name), {
      label: `Repeat: ${field.label}`,
      category: "Content",
      select: true,
      content: repeatCollectionDefinition(field) as never,
    });
  }
};
