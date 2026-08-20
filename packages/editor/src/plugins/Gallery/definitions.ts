import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks";
import type { ComponentDefinition } from "../../blocks/types";
import { LIGHTBOX_Z_CLASS } from "../../overlay/layers";

/**
 * The gallery's markup, as builders — so the same section can be assembled two ways.
 *
 * ## Why this is composition rather than one shape
 *
 * A gallery is the archetypal *sellable* block, and **a section containing a repeat can
 * never be sold**: `serializeBlock` → `assertNoCollections` refuses any fragment holding
 * a `data-collection`, for two measured reasons in its own docblock (a fragment's rules
 * are `selectorsAdd`-shaped and GrapesJS wipes those off a collection's template item at
 * the second row, and a fragment carries no content-field definitions so the buyer would
 * have nothing to repeat over).
 *
 * A gallery is also the archetypal *customer-driven* block — the couple's photos are
 * their data, not the designer's.
 *
 * Both, without two component types and two lightboxes:
 *
 * - `srg-comp-gallery-1` ships a **static** grid of `type: "image"` cards. Sellable, and
 *   the common case: a fixed set of photos the designer or couple picked.
 * - A second Blocks-panel entry, `Galeri: <label>`, is registered at runtime by
 *   `syncRepeatBlocks` for each repeater field that has an image column. It is the
 *   *same section* with a `data-collection` in its grid slot.
 *
 * The lightbox script cannot tell a static `figure[data-gallery="item"]` from a repeat
 * row of the same shape, and **must not be able to** — that is what makes the second
 * mode free rather than a second implementation.
 *
 * The constraint enforces itself, too: `PluginContentFields` (which calls
 * `syncRepeatBlocks`) is registered only in the **template** editor, so a designer in
 * the block editor is never offered the entry `assertNoCollections` would refuse, and a
 * customer editing an invitation cannot introduce a collection into a page.
 *
 * ## Direction of dependency
 *
 * `gallerySection` takes the grid's children as an argument. The collection node is built
 * in `plugins/ContentFields/repeat-blocks.ts` — which already owns `repeatVariable` and
 * the content-field imports — and passed *in*. Importing that primitive here while
 * `repeat-blocks.ts` imports this builder would be a module cycle.
 */

export const GALLERY_CLASS = "srg-gallery";
export const GALLERY_ITEM_CLASS = "srg-gallery-item";

/** Placeholder photos for the static grid, so a dropped block is immediately stylable. */
const PLACEHOLDER_CAPTIONS = ["Lamaran", "Prewedding", "Keluarga", "Sahabat"];

/**
 * One photo card.
 *
 * **Opts out of the lock explicitly.** `lockOne` does `{ ...LOCK_PROPS, ...node }`, so a
 * node's own value wins — and a card must stay draggable, removable and copyable,
 * because adding a fifth photo or reordering four is the most ordinary thing a designer
 * does to a gallery. Same argument the gift block makes for its rekening cards.
 */
export const photoCard = (
  caption: string,
  /** A real photo URL. Omitted for the shipped placeholders a designer replaces. */
  src?: string,
): ComponentDefinition => ({
  tagName: "figure",
  name: "Photo",
  draggable: true,
  removable: true,
  copyable: true,
  /**
   * `tabindex` and `role` are what make the gallery usable without a mouse.
   *
   * A bare `<figure>` is not focusable, so a keyboard user could not open the lightbox at
   * all — and the script's focus-restore-on-close had nothing to return focus *to*, which
   * is how this was found. `role="button"` is what makes a screen reader announce it as
   * activatable rather than as an image with a caption.
   *
   * A real `<button>` around the image would be better semantics, but it would restructure
   * the card a designer has to be able to restyle freely. This is the smaller change that
   * gets the behaviour right.
   */
  attributes: { "data-gallery": "item", tabindex: "0", role: "button" },
  classes: [
    GALLERY_ITEM_CLASS,
    "relative",
    "overflow-hidden",
    "rounded-lg",
    "cursor-zoom-in",
  ],
  components: [
    {
      // A real `type: "image"`, so each card gets the asset picker *and* the
      // bind-to-content-field button from the DataSources plugin with no work here —
      // which is a third perfectly good mode: four cards bound to four scalar fields.
      type: "image",
      name: "Photo image",
      classes: ["w-full", "h-full", "object-cover"],
      ...(src ? { src } : {}),
    },
    {
      tagName: "figcaption",
      type: "text",
      name: "Caption",
      attributes: { "data-gallery": "caption" },
      classes: ["text-xs", "opacity-70", "pt-1"],
      components: [{ type: "textnode", content: caption }],
    },
  ],
});

const heading = (): ComponentDefinition => ({
  tagName: "div",
  name: "Heading",
  classes: ["flex", "flex-col", "gap-1"],
  components: [
    {
      tagName: "h3",
      type: "text",
      classes: ["text-lg", "font-semibold"],
      components: [{ type: "textnode", content: "Galeri" }],
    },
    {
      tagName: "p",
      type: "text",
      classes: ["text-sm", "opacity-70"],
      components: [
        { type: "textnode", content: "Momen-momen yang kami simpan" },
      ],
    },
  ],
});

/**
 * The lightbox overlay.
 *
 * Ships present but inert (`data-open="false"`), styled through data-attribute variants
 * rather than by adding and removing classes, so it is selectable and stylable on the
 * canvas while closed — the cover block's problem, and the reason its `forceOpen` trait
 * exists.
 */
const lightbox = (): ComponentDefinition => ({
  tagName: "div",
  name: "Lightbox",
  attributes: {
    "data-gallery": "lightbox",
    "data-open": "false",
    role: "dialog",
    "aria-modal": "true",
  },
  classes: [
    "srg-gallery-lightbox",
    "fixed",
    "inset-0",
    /**
     * Below the cover, which is the layer above it — see `overlay/layers.ts`.
     * It used to be `z-50` too, and a tie is decided by document order rather
     * than by anything anyone chose.
     */
    LIGHTBOX_Z_CLASS,
    "flex",
    "flex-col",
    "items-center",
    "justify-center",
    "gap-3",
    "bg-black/90",
    "p-4",
    "transition-opacity",
    "data-[open=false]:pointer-events-none",
    "data-[open=false]:opacity-0",
    "data-[open=true]:opacity-100",
  ],
  components: [
    {
      /**
       * ⚠️ A plain `tagName: "img"` with **no `type`**, and both reasons matter.
       *
       * 1. A `type: "image"` with no `src` publishes GrapesJS's own grey-mountain
       *    `data:image/svg+xml` placeholder — visible behind the overlay on every page.
       * 2. The DataSources plugin's `updateAttributes` re-asserts the model's `src` onto
       *    the element after every attribute change, which would fight the script's
       *    `setAttribute("src", …)` on the canvas.
       *
       * An absent `type` is legal and is the normal case for a plain element.
       */
      tagName: "img",
      name: "Stage",
      attributes: { "data-gallery": "stage", alt: "" },
      classes: ["max-h-[70vh]", "max-w-full", "object-contain"],
    },
    {
      tagName: "p",
      type: "text",
      name: "Lightbox caption",
      attributes: { "data-gallery": "lightbox-caption", hidden: "true" },
      classes: ["text-sm", "text-white/80", "text-center"],
    },
    {
      tagName: "div",
      name: "Lightbox controls",
      classes: ["flex", "items-center", "gap-4"],
      components: [
        {
          tagName: "button",
          type: "text",
          name: "Previous",
          attributes: {
            type: "button",
            "data-gallery": "prev",
            "aria-label": "Foto sebelumnya",
          },
          classes: ["px-3", "py-2", "text-white", "text-sm"],
          components: [{ type: "textnode", content: "‹" }],
        },
        {
          tagName: "span",
          type: "text",
          name: "Counter",
          attributes: { "data-gallery": "counter" },
          classes: ["text-xs", "text-white/70", "tabular-nums"],
          components: [{ type: "textnode", content: "1 / 4" }],
        },
        {
          tagName: "button",
          type: "text",
          name: "Next",
          attributes: {
            type: "button",
            "data-gallery": "next",
            "aria-label": "Foto berikutnya",
          },
          classes: ["px-3", "py-2", "text-white", "text-sm"],
          components: [{ type: "textnode", content: "›" }],
        },
      ],
    },
    {
      tagName: "button",
      type: "text",
      name: "Close",
      attributes: {
        type: "button",
        "data-gallery": "close",
        "aria-label": "Tutup",
      },
      classes: ["absolute", "top-4", "right-4", "text-white", "text-sm", "px-3", "py-2"],
      components: [{ type: "textnode", content: "Tutup" }],
    },
  ],
});

/** The grid, which is the one part a designer must be able to restructure. */
export const galleryGrid = (
  children: ComponentDefinition[],
): ComponentDefinition => ({
  tagName: "div",
  name: "Grid",
  attributes: { "data-gallery": "grid" },
  classes: ["srg-gallery-grid", "grid", "grid-cols-2", "gap-2"],
  components: children,
});

/**
 * The whole section.
 *
 * The heading and the lightbox go through `lockDefinitions` — a customer retyping a
 * caption must not be able to drag the overlay out of the block. The **grid does not**:
 * it is where photos are added, removed and reordered, and where a `Galeri:` entry drops
 * its collection.
 */
export const gallerySectionComponents = (
  gridChildren?: ComponentDefinition[],
): ComponentDefinition[] => [
  ...lockDefinitions([heading()]),
  galleryGrid(
    gridChildren ?? PLACEHOLDER_CAPTIONS.map((caption) => photoCard(caption)),
  ),
  ...lockDefinitions([lightbox()]),
];

export const gallerySection = (
  gridChildren?: ComponentDefinition[],
): ComponentDefinition => ({
  name: "Galeri",
  [SRG_GROUP_PROP]: true,
  classes: [GALLERY_CLASS, "w-full", "max-w-sm", "mx-auto", "p-4", "relative"],
  components: gallerySectionComponents(gridChildren),
});

/** The type id, so a Blocks entry can reference it without a string literal. */
export const GALLERY_COMPONENT_TYPE = "srg-comp-gallery-1";
