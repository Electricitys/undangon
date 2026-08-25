/**
 * How each panel mode groups the properties that exist.
 *
 * ## This module declares an *arrangement*, never a property
 *
 * `constants/default-undangon-style-manager-config.ts` stays the single
 * declaration of **what properties exist** — their types, units, keywords and
 * `canRef` flags. This file only says which names appear together and in what
 * order. It holds no types, no widgets and no writers, so:
 *
 * - a property added once shows up in both modes;
 * - every fix `StylePropertyField` already carries — the bind button and its two
 *   channels, `FieldDataBound`, `BreakpointIndicator`, the own-vs-inherited clear —
 *   is inherited by both modes for free;
 * - and the panel keeps exactly one write path, so a value cannot mean two things.
 *
 * The alternatives were rejected on those grounds. Swapping GrapesJS sector configs
 * at runtime rebuilds the `Property` models and discards every field's draft state,
 * and would need each property declared twice. A bespoke second panel with its own
 * writers would be two sources of truth for one declaration — the exact failure
 * [ADR 0030] and [ADR 0031] exist to prevent, and one this editor has already paid
 * for once when the style bind button read the available fields differently from
 * the trait picker and got a different, wrong answer.
 *
 * ## Structural types, not GrapesJS imports
 *
 * `NamedProperty` and `PropertySource` are the smallest shapes these functions
 * need, and GrapesJS' `Property` and `Sector` satisfy both. Generic, so passing
 * real sectors gives back real `Property` objects with nothing cast — and a test
 * can pass a two-line fake instead of booting an editor, the same way
 * `Layers/drill.test.ts` does.
 */

/** Anything that can say what CSS property it is. `Property` satisfies this. */
export type NamedProperty = { getName: () => string };

/** Anything that can list properties. `Sector` satisfies this. */
export type PropertySource<P extends NamedProperty> = {
  getProperties: () => P[];
};

/**
 * A bespoke control a group renders above its fields.
 *
 * A group naming a control the panel does not render yet gets its fields and
 * nothing else, which is why declaring a slot early costs nothing — `size-mode`
 * (Figma's Fixed/Hug/Fill) is still in that state.
 */
export type ArrangementControl =
  | "position-controls"
  | "layout-controls"
  | "size-mode";

export type ArrangementGroup = {
  /** Stable across renames — it is the section's `data-style-group` handle. */
  id: string;
  label: string;
  /** CSS property names, in display order. */
  properties: readonly string[];
  control?: ArrangementControl;
  /**
   * Per-property width classes, keyed by property name, merged over the default
   * that `prop.isFull()` picks. Only worth setting where a control genuinely needs
   * the room — a segmented control with five options is unreadable at half width.
   */
  widths?: Readonly<Record<string, string>>;
};

export type ResolvedGroup<P extends NamedProperty> = {
  group: ArrangementGroup;
  properties: P[];
};

/**
 * Design mode, mapped onto Figma's panel and built almost entirely from properties
 * that already existed.
 *
 * The mapping is deliberate rather than decorative: Figma's *Auto layout* is flex,
 * its *Fill* is a background, its *Stroke* is a border, its *Effects* are a shadow
 * and an opacity. Naming the groups the way a designer already thinks is most of
 * what this mode is.
 *
 * Two notes on the contents:
 *
 * - **`padding` appears under Auto layout**, though it is declared in the Dimension
 *   sector. That regrouping is the whole point of this layer — Figma treats padding
 *   as part of auto layout, and a designer looking for it looks there.
 * - **`display` leads Auto layout** rather than sitting in a General group, because
 *   it is the switch that makes the rest of the group mean anything.
 */
export const DESIGN_GROUPS: readonly ArrangementGroup[] = [
  {
    id: "position",
    label: "Position",
    /*
     * The switch and the pad together ([ADR 0045]). `position` is deliberately
     * absent from the properties: its four-value radio is a CSS concept no design
     * tool shows — the switch answers the one question a designer asks of it
     * ("does this move freely?"), and `relative`/`fixed` stay reachable in the
     * CSS tab, where the property is still declared.
     */
    control: "position-controls",
    properties: ["left", "top", "right", "bottom", "z-index", "rotate"],
  },
  {
    id: "size",
    label: "Size",
    properties: ["width", "height", "max-width", "min-height"],
  },
  {
    id: "layout",
    label: "Auto layout",
    // The Freeform switch — a container's layout mode belongs where flex, gap
    // and padding already live ([ADR 0047]).
    control: "layout-controls",
    properties: [
      "display",
      "flex-direction",
      "flex-wrap",
      "gap",
      "justify-content",
      "align-items",
      "align-content",
      "padding",
    ],
    widths: {
      display: "w-full",
      // Segmented controls: five options each, illegible at half width.
      "justify-content": "w-full",
      "align-items": "w-full",
      "align-content": "w-full",
      padding: "w-full",
    },
  },
  {
    id: "child",
    label: "In its parent",
    properties: ["flex-grow", "flex-shrink", "flex-basis", "align-self", "order", "margin"],
    widths: { "align-self": "w-full", margin: "w-full" },
  },
  {
    id: "text",
    label: "Text",
    properties: [
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "letter-spacing",
      "color",
      "text-align",
      "text-shadow",
    ],
    widths: { "text-align": "w-full" },
  },
  {
    id: "fill",
    label: "Fill",
    properties: ["background-color", "background"],
  },
  {
    id: "stroke",
    label: "Stroke",
    properties: ["border", "border-radius"],
  },
  {
    id: "effects",
    label: "Effects",
    properties: ["box-shadow", "opacity"],
  },
  {
    id: "extra",
    label: "More",
    properties: ["transition", "transform", "object-fit", "float"],
  },
];

/**
 * Every property the panel was handed, by CSS name.
 *
 * **First occurrence wins.** No name is declared in two sectors today, but if one
 * ever is, panel order is the tie-break a reader would expect — and silently
 * preferring the later sector would make the winner depend on config ordering
 * nobody was thinking about.
 */
export const propertyIndex = <P extends NamedProperty>(
  sectors: PropertySource<P>[],
): Map<string, P> => {
  const index = new Map<string, P>();

  for (const sector of sectors) {
    for (const property of sector.getProperties()) {
      const name = property.getName();
      if (!index.has(name)) index.set(name, property);
    }
  }

  return index;
};

/**
 * Groups paired with the live properties they name.
 *
 * **A name that resolves to nothing is skipped, and a group left with no properties
 * is dropped.** That is the safety property of this whole design: an edit to the
 * sector config, or a property GrapesJS decides to hide for this element, can only
 * make the panel smaller — never throw, never render an empty accordion, never a
 * blank field with a label and no control. A group vanishing is a visible, harmless
 * failure; a crash inside the right sidebar takes the editor's whole inspector
 * down.
 *
 * This is also what makes the mode robust against per-element visibility: GrapesJS
 * hides properties an element cannot use, and design mode should shrink to fit
 * rather than advertise controls that do nothing.
 */
export const resolveGroups = <P extends NamedProperty>(
  groups: readonly ArrangementGroup[],
  index: Map<string, P>,
): ResolvedGroup<P>[] => {
  const resolved: ResolvedGroup<P>[] = [];

  for (const group of groups) {
    const properties: P[] = [];

    for (const name of group.properties) {
      const property = index.get(name);
      if (property) properties.push(property);
    }

    if (properties.length) resolved.push({ group, properties });
  }

  return resolved;
};
