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
import {
  BLOCK_CATEGORY_CONTENT,
  BLOCK_CATEGORY_SECTIONS,
} from "../../blocks/categories";
// The gallery exports builders that take children; the collection node is built here and
// passed in. Importing `repeatVariable` over there instead would be a module cycle.
import {
  GALLERY_COMPONENT_TYPE,
  GALLERY_ITEM_CLASS,
  gallerySectionComponents,
} from "../Gallery/definitions";
import {
  DRESSCODE_ITEM_CLASS,
  dresscodeSection,
} from "../Dresscode/definitions";
import { boundStyleAttr } from "../../render/bound-styles";
// The one builder every collection item goes through, so the three props that keep a
// template from being deleted cannot be forgotten by one call site. In `blocks/` rather
// than in a plugin, because all three repeaters need it and two of them must not import
// each other.
import {
  DATA_COLLECTION_ITEM_TYPE,
  DATA_COLLECTION_TYPE,
  repeatItemDefinition,
} from "../../blocks/collection-item";
import { CUSTOM_NAME_PROP } from "../Layers/layer-manager/rename";

export { DATA_COLLECTION_TYPE, DATA_COLLECTION_ITEM_TYPE };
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

/** The class every colour swatch carries, for the same reason as `REPEAT_ITEM_CLASS`. */
export const SWATCH_CLASS = "srg-swatch";

/**
 * A colour column, as a painted swatch.
 *
 * A plain `<div>` whose `background-color` is bound to the row — the same thing a
 * designer gets by selecting any element and binding `background-color` in the Style
 * panel, which is the point: one mechanism, not a bespoke type for the one case the
 * product happens to ship.
 *
 * The declaration cannot go where a style normally goes. `avoidInlineStyle` sends it
 * to an `#id` CSS rule, a `CssRule` has no `collectionsStateMap`, and every row of a
 * repeat shares the template's id — measured, one rule holding whichever row
 * resolved last. So it travels as a `data-srg-style-*` attribute resolver, which is
 * per row *and* re-renders the DOM when it re-resolves, and is hoisted back into a
 * real declaration by `render/bound-styles.ts` on the page and
 * `plugins/BoundStyles` on the canvas ([ADR 0038]).
 *
 * An empty colour needs no fallback: no value, no declaration, so the swatch is
 * transparent and its border is what reads as "not chosen yet". `DEFAULT_COLOR_VALUE`
 * separately seeds a *new* row with a real grey.
 */
const swatchDefinition = (
  collectionId: string,
  sub: ContentSubFieldDef,
): Record<string, unknown> => ({
  tagName: "div",
  // `custom-name`, not `name`: `Component.getName` reads that prop first.
  [CUSTOM_NAME_PROP]: sub.label || "Warna",
  droppable: false,
  // ⚠️ `classes`, never `attributes.class`. This node carries an attribute resolver,
  // and `initClasses` lifts `class` out of already-evaluated attributes — which drops
  // the resolver from the *saved* document. `render/attribute-resolver.test.ts`.
  classes: [SWATCH_CLASS, "size-5", "shrink-0", "rounded-full", "border", "border-black/10"],
  attributes: {
    [boundStyleAttr("background-color")]: repeatVariable(collectionId, sub.name),
  },
});

/**
 * A starter element for one column, bound to it.
 *
 * The text node holds the usual invariant by construction: no children and
 * `editable: false`, so `__innerHTML` returns `content` and the RTE's
 * `syncContent` cannot drop the resolver on a double-click.
 *
 * ## An image column is an ordinary `type: "image"`, bound through its `src` prop
 *
 * The same shape as every other bound image (`applyImageBinding`), and that is
 * the point: there is one way to bind an image, inside a repeat or out of it.
 *
 * It has not always been. This used to be a plain `img` with `type: "default"`
 * and the resolver in its `src` *attribute*, to escape
 * `ComponentImageView.updateSrc` — one line, `model.addAttributes({ src:
 * model.getSrcResult() })`, which writes each row's resolved src into `attributes`,
 * a property collection rows **share**, so the last row overwrote all of them. The
 * escape worked but cost the image type entirely: no asset manager, no resize
 * handles, no `alt`, and a component labelled "Default" on the canvas.
 *
 * That view is now repaired at source — it writes the element rather than the
 * model (see `plugins/DataSources/grapesjs-plugin.ts`) — so the reason to avoid
 * `type: "image"` is gone. What makes the prop the right home for the resolver is
 * that GrapesJS marks a *prop* holding a collection resolver as per-instance,
 * measured:
 *
 * ```
 * per-row get('src')      : ['/a.jpg', '/b.jpg', '/c.jpg']
 * per-row symbol override : ['locked', 'layerable', 'src']   ← `src`, per row
 * ```
 *
 * The attribute is *not* a workable alternative on a `type: "image"`:
 * `getAttrToHTML` overwrites `attr.src` from the prop, so an attribute-bound
 * image publishes the placeholder SVG on every row.
 */
const columnDefinition = (
  collectionId: string,
  sub: ContentSubFieldDef,
): Record<string, unknown> => {
  if (sub.control === "image") {
    // The resolver goes in the `src` prop, never `attributes.src`. See above.
    return { type: "image", src: repeatVariable(collectionId, sub.name) };
  }

  if (sub.control === "color") return swatchDefinition(collectionId, sub);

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
      /**
       * Through `repeatItemDefinition`, like the two composed repeaters — this was
       * the one that built its item inline, and so the one whose template item was
       * still `copyable: true`.
       *
       * `removable`/`draggable` were covered by `ComponentDataOutput.defaults`, so
       * nothing looked wrong. `copyable` is not in those defaults and inherits
       * `true`: the item could be duplicated into a second child, which the
       * collection ignores past index 0 — a copy that looks placed and renders
       * nothing. That is the whole reason the builder exists, quoted in its own
       * docblock, and this call site was bypassing it.
       */
      repeatItemDefinition(
        // A repeater with no columns yet is legal — a designer mid-edit — and gets
        // an empty item rather than nothing, so the drop still lands somewhere they
        // can see and style.
        columns.map((sub) => columnDefinition(collectionId, sub)),
        // `attributes.class`, the shape the gallery's item uses. Safe because the
        // fence in `render/attribute-resolver.test.ts` is per *node*: this item
        // carries no resolver of its own. A colour column's resolver sits on a
        // `<rect>` two levels down, which has no `class` at all.
        { attributes: { class: [REPEAT_ITEM_CLASS] } },
      ),
    ],
  };
};

/** Prefix for the composed gallery entries, so the sweep below can find them. */
export const GALLERY_BLOCK_PREFIX = "srg-gallery-repeat-";

export const galleryBlockId = (fieldName: string): string =>
  `${GALLERY_BLOCK_PREFIX}${fieldName}`;

/** A repeater is gallery-shaped when it has at least one image column. */
const imageColumn = (field: ContentFieldDef): ContentSubFieldDef | undefined =>
  (field.fields ?? []).find((sub) => sub.control === "image");

const captionColumn = (field: ContentFieldDef): ContentSubFieldDef | undefined =>
  (field.fields ?? []).find(
    (sub) => sub.control === "text" || sub.control === "textarea",
  );

/**
 * The collection that goes in a gallery section's grid slot.
 *
 * Built here rather than in `plugins/Gallery` because this module already owns
 * `repeatVariable` and the content-field imports; the gallery exports a builder that
 * takes children, and the node is passed *in*. The other direction would be a cycle.
 *
 * Columns map to slots **explicitly**, and only two of them: the first image column
 * becomes the photo, the first text column becomes the caption, everything else is
 * ignored. That mapping is why the panel entry is offered only for a field with an image
 * column — a repeater of `{time, title}` is an agenda, not a gallery.
 *
 * The item carries **both** classes: `srg-repeat-item` so the generic repeat rule
 * applies, and `srg-gallery-item` so one class rule styles static cards and repeat rows
 * identically. Styled by class, never by id and never `selectorsAdd` — measured: a
 * `selectorsAdd` rule is wiped at the second row, an id rule is cloned and accumulates
 * every save, a class rule is stable.
 */
export const galleryRepeatDefinition = (
  field: ContentFieldDef,
): Record<string, unknown> => {
  const collectionId = field.name;
  const photo = imageColumn(field);
  const caption = captionColumn(field);

  return {
    type: DATA_COLLECTION_TYPE,
    name: `Galeri: ${field.label}`,
    attributes: { class: [REPEAT_CLASS] },
    dataResolver: {
      collectionId,
      dataSource: { type: DATA_VARIABLE_TYPE, path: contentFieldPath(field.name) },
    },
    components: [
      repeatItemDefinition(
        [
          // The resolver goes in the `src` PROP, never `attributes.src`:
          // `getAttrToHTML` overwrites `attr.src` from the prop, so an
          // attribute-bound image publishes the placeholder SVG on every row.
          ...(photo
            ? [{ type: "image", src: repeatVariable(collectionId, photo.name) }]
            : []),
          ...(caption
            ? [
                {
                  type: "text",
                  editable: false,
                  attributes: { "data-gallery": "caption" },
                  content: repeatVariable(collectionId, caption.name),
                },
              ]
            : []),
        ],
        {
          name: field.itemLabel || "Foto",
          // `data-gallery="item"` is what the lightbox script enumerates. It is on the
          // template item, and every clone inherits it because rows share one
          // `attributes` object.
          attributes: {
            "data-gallery": "item",
            class: [REPEAT_ITEM_CLASS, GALLERY_ITEM_CLASS],
          },
        },
      ),
    ],
  };
};

/** Prefix for the composed dresscode entries, so the sweep below can find them. */
export const DRESSCODE_BLOCK_PREFIX = "srg-dresscode-repeat-";

export const dresscodeBlockId = (fieldName: string): string =>
  `${DRESSCODE_BLOCK_PREFIX}${fieldName}`;

/** A repeater is dresscode-shaped when it has at least one colour column. */
export const colorColumn = (
  field: ContentFieldDef,
): ContentSubFieldDef | undefined =>
  (field.fields ?? []).find((sub) => sub.control === "color");

/**
 * The collection that goes in a dresscode section's row slot.
 *
 * The gallery's shape exactly, and here for the same reason: this module owns
 * `repeatVariable` and the content-field imports, and `plugins/Dresscode` exports a
 * builder that takes children. Importing the other way would be a cycle.
 *
 * Columns map to slots explicitly — the first colour column paints the swatch, the
 * first text column names it, everything else is ignored. Which is why the panel
 * entry is offered only for a field that has a colour column: a repeater of
 * `{title, startAt}` is an agenda, not a palette.
 */
export const dresscodeRepeatDefinition = (
  field: ContentFieldDef,
): Record<string, unknown> => {
  const collectionId = field.name;
  const colour = colorColumn(field);
  const label = captionColumn(field);

  return {
    type: DATA_COLLECTION_TYPE,
    name: `Dresscode: ${field.label}`,
    attributes: { class: [REPEAT_CLASS] },
    dataResolver: {
      collectionId,
      dataSource: {
        type: DATA_VARIABLE_TYPE,
        path: contentFieldPath(field.name),
      },
    },
    components: [
      repeatItemDefinition(
        [
          ...(colour ? [swatchDefinition(collectionId, colour)] : []),
          ...(label
            ? [
                {
                  type: "text",
                  editable: false,
                  attributes: { "data-dresscode": "name" },
                  classes: ["text-xs", "opacity-70"],
                  content: repeatVariable(collectionId, label.name),
                },
              ]
            : []),
        ],
        {
          name: field.itemLabel || "Warna",
          // `classes` rather than `attributes.class`. Not because this node needs
          // it — the fence is per node and the resolver is on a `<rect>` two levels
          // down — but because this file keeps one convention, so nobody has to
          // remember which nodes are the dangerous ones.
          classes: [REPEAT_ITEM_CLASS, DRESSCODE_ITEM_CLASS],
          attributes: { "data-dresscode": "item" },
        },
      ),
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
    if (
      id.startsWith(REPEAT_BLOCK_PREFIX) ||
      id.startsWith(GALLERY_BLOCK_PREFIX) ||
      id.startsWith(DRESSCODE_BLOCK_PREFIX)
    ) {
      blocks.remove(id);
    }
  }

  for (const field of fields) {
    if (field.control !== "repeater") continue;
    blocks.add(repeatBlockId(field.name), {
      label: `Repeat: ${field.label}`,
      category: BLOCK_CATEGORY_CONTENT,
      select: true,
      content: repeatCollectionDefinition(field) as never,
    });

    /**
     * A second entry for a repeater that is gallery-shaped: the same section
     * `srg-comp-gallery-1` ships, with this field's collection in its grid slot and a
     * working lightbox around it.
     *
     * Offered under **Invitation sections** rather than Content, because what a designer
     * drops is a whole section, not a bare list. Only for a field with an image column —
     * see `galleryRepeatDefinition`.
     *
     * This entry produces a section that **cannot be saved as a marketplace block**
     * (`assertNoCollections`). That is contained by construction: `syncRepeatBlocks` is
     * only ever called by `PluginContentFields`, which is registered in the template
     * editor alone — so the entry does not exist in the block editor, where saving
     * happens.
     */
    /**
     * And a third for a repeater that is dresscode-shaped: the same section the
     * Dresscode block drops, with this field's collection in its row slot.
     *
     * Unlike the gallery's there is no component type to reference — a dresscode
     * needs no script, so the section is plain markup with `SRG_GROUP_PROP`. That
     * is the payoff of painting through an SVG `fill`: nothing has to be
     * registered anywhere for this to publish.
     */
    if (colorColumn(field)) {
      blocks.add(dresscodeBlockId(field.name), {
        label: `Dresscode: ${field.label}`,
        category: BLOCK_CATEGORY_SECTIONS,
        select: true,
        content: dresscodeSection([dresscodeRepeatDefinition(field)]) as never,
      });
    }

    if (!imageColumn(field)) continue;

    blocks.add(galleryBlockId(field.name), {
      label: `Galeri: ${field.label}`,
      category: BLOCK_CATEGORY_SECTIONS,
      select: true,
      content: {
        type: GALLERY_COMPONENT_TYPE,
        // Overrides the type's static grid with this field's collection, leaving the
        // heading, the lightbox and the script exactly as the type ships them.
        components: gallerySectionComponents([galleryRepeatDefinition(field)]),
      } as never,
    });
  }
};
