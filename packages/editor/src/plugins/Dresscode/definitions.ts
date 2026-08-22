import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks";
import type { ComponentDefinition } from "../../blocks/types";
import { boundStyleAttr } from "../../render/bound-styles";

/**
 * *Dresscode* — the palette the couple asks guests to wear.
 *
 * ## Composition, for the same reason the gallery composes
 *
 * A section holding a `data-collection` **can never be sold** (`serializeBlock` →
 * `assertNoCollections`). A dresscode is also archetypally *customer-driven*: the
 * colours are the couple's choice, not the designer's. So the row is a slot, and
 * the same section is assembled two ways:
 *
 * - the block this plugin registers puts a collection over the `dresscode` content
 *   field in it, and declares that field on drop;
 * - `syncRepeatBlocks` registers a `Dresscode: <label>` entry for **any** repeater
 *   field that has a colour column, the same way it does for galleries.
 *
 * Nothing here knows which one it is holding, which is what keeps the second mode
 * free rather than a second implementation.
 *
 * ## Direction of dependency
 *
 * `dresscodeSectionComponents` takes the row's children as an argument. The
 * collection node is built in `plugins/ContentFields/repeat-blocks.ts`, which owns
 * `repeatVariable` and the content-field imports, and passed *in*. Importing that
 * primitive here while `repeat-blocks.ts` imports this builder would be a cycle.
 */

export const DRESSCODE_CLASS = "srg-dresscode";
export const DRESSCODE_ROW_CLASS = "srg-dresscode-row";
export const DRESSCODE_ITEM_CLASS = "srg-dresscode-item";

/**
 * One swatch and its name, with a **literal** colour.
 *
 * Only for the static default below — the bound version comes from
 * `swatchDefinition` in `repeat-blocks.ts`, which puts a resolver in the same
 * attribute instead of a literal. One shape, one class, so a rule styles both.
 */
export const swatchCard = (
  colour: string,
  label: string,
): ComponentDefinition => ({
  tagName: "div",
  name: "Warna",
  draggable: true,
  removable: true,
  copyable: true,
  classes: [DRESSCODE_ITEM_CLASS, "flex", "flex-col", "items-center", "gap-1"],
  components: [
    {
      tagName: "div",
      name: "Warna",
      droppable: false,
      classes: ["srg-swatch", "size-8", "shrink-0", "rounded-full", "border", "border-black/10"],
      // A literal here, a bound resolver in `swatchDefinition` — same attribute, so
      // one class rule styles a static card and a repeat row identically.
      attributes: { [boundStyleAttr("background-color")]: colour },
    },
    {
      tagName: "span",
      type: "text",
      name: "Nama warna",
      classes: ["text-xs", "opacity-70"],
      components: [{ type: "textnode", content: label }],
    },
  ],
});

/** What a designer sees before any field exists. Replaced by the real palette. */
const PLACEHOLDER_COLOURS: readonly [string, string][] = [
  ["#8a9a5b", "Sage"],
  ["#c9a227", "Emas"],
  ["#7d5a5a", "Dusty rose"],
];

const heading = (): ComponentDefinition => ({
  tagName: "div",
  name: "Heading",
  classes: ["flex", "flex-col", "gap-1"],
  components: [
    {
      tagName: "h3",
      type: "text",
      classes: ["text-lg", "font-semibold"],
      components: [{ type: "textnode", content: "Dresscode" }],
    },
    {
      tagName: "p",
      type: "text",
      classes: ["text-sm", "opacity-70"],
      components: [
        {
          type: "textnode",
          content: "Warna yang kami harapkan dikenakan para tamu",
        },
      ],
    },
  ],
});

/**
 * The row of swatches — the one part a designer must be able to restructure, and
 * where a `Dresscode:` entry drops its collection.
 */
export const dresscodeRow = (
  children: ComponentDefinition[],
): ComponentDefinition => ({
  tagName: "div",
  name: "Warna",
  attributes: { "data-dresscode": "row" },
  classes: [
    DRESSCODE_ROW_CLASS,
    "flex",
    "flex-wrap",
    "items-start",
    "justify-center",
    "gap-4",
    "pt-3",
  ],
  components: children,
});

/**
 * The whole section. The heading is locked — a customer renaming a colour must not
 * be able to drag the title out of the block — and the row is not, because that is
 * where colours are added, removed and reordered.
 */
export const dresscodeSectionComponents = (
  rowChildren?: ComponentDefinition[],
): ComponentDefinition[] => [
  ...lockDefinitions([heading()]),
  dresscodeRow(
    rowChildren ??
      PLACEHOLDER_COLOURS.map(([colour, label]) => swatchCard(colour, label)),
  ),
];

export const dresscodeSection = (
  rowChildren?: ComponentDefinition[],
): ComponentDefinition => ({
  name: "Dresscode",
  [SRG_GROUP_PROP]: true,
  classes: [DRESSCODE_CLASS, "w-full", "max-w-sm", "mx-auto", "p-4", "text-center"],
  components: dresscodeSectionComponents(rowChildren),
});
