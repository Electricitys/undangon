import type { Component } from "grapesjs";

/**
 * Who gets an empty-state affordance, and what it says.
 *
 * Split out from `grapesjs-plugin.ts` on purpose: everything here is a **pure
 * function of the model**, so it is testable in the package's node-environment
 * vitest (there is no jsdom config). The plugin is then a thin layer that reads
 * these answers and writes them to the DOM.
 */

/** Carries the label copy. Present on every empty drop target. */
export const EMPTY_ATTR = "data-srg-empty";

/**
 * Present only when the element renders too short to click. This is what carries
 * `min-height`, and splitting it from {@link EMPTY_ATTR} is the whole trick: an
 * empty box that already has size needs no reserved space and no hairline, so it
 * looks exactly like the published page until you hover it.
 */
export const COLLAPSED_ATTR = "data-srg-empty-collapsed";

/** Carries the placeholder copy for an empty text component. */
export const EMPTY_TEXT_ATTR = "data-srg-empty-text";

/** The escape hatch, set by a designer on a component that is meant to be empty. */
export const EMPTY_OK_ATTR = "data-srg-empty-ok";

/** Set on the canvas `<body>` while a drag is in flight. */
export const DRAGGING_ATTR = "data-srg-dragging";

/** Below this many CSS pixels an empty element is effectively unclickable. */
export const COLLAPSED_HEIGHT_PX = 24;

/**
 * Tags that are empty by definition. `:empty` cannot tell these apart from a
 * container nobody has filled in yet, which is the single biggest reason the old
 * `[data-gjs-type]:empty` rule misfired.
 *
 * Wider than the HTML spec's own void-element list on purpose: `textarea`,
 * `select`, `audio`, `video` and `canvas` all *can* hold markup, but none of them
 * can hold a **component**, so an affordance inviting a drop is a lie. The
 * wishes block's `<textarea>` is why `textarea` is here — it was getting the
 * hairline, and the hairline's `border-radius` was flattening its `rounded-lg`.
 */
const VOID_TAGS = new Set([
  "area",
  "audio",
  "br",
  "canvas",
  "col",
  "embed",
  "hr",
  "iframe",
  "img",
  "input",
  "object",
  "select",
  "source",
  "svg",
  "textarea",
  "track",
  "video",
  "wbr",
]);

/** Types whose emptiness is a *text* problem, answered by {@link emptyTextLabel}. */
const TEXTUAL_TYPES = new Set(["text", "textnode", "comment"]);

const tagOf = (component: Component): string =>
  String(component.get("tagName") ?? "").toLowerCase();

const typeOf = (component: Component): string =>
  String(component.get("type") ?? "");

const hasOptOut = (component: Component): boolean =>
  EMPTY_OK_ATTR in (component.getAttributes() ?? {});

/** The `content` string GrapesJS keeps for text-bearing components. */
const contentOf = (component: Component): string =>
  String(component.get("content") ?? "").trim();

/**
 * `droppable` is the allowlist, and it is one the codebase already maintains:
 * `Columns` sets `droppable: true` on a cell and `droppable: ".srg-layout-col"`
 * on a row. A selector string, an array of selectors and a predicate function all
 * mean "this accepts children" — only an explicit `false` means it does not.
 */
const acceptsChildren = (component: Component): boolean => {
  const droppable = component.get("droppable");
  // GrapesJS's own default for an unspecified `droppable` is `true`.
  if (droppable === undefined) return true;
  return Boolean(droppable);
};

/**
 * The label for an empty drop target, or `null` if this component should be left
 * alone.
 *
 * Returns the **whole sentence** rather than just the component name so the copy
 * lives in one place. The CSS is then a dumb `content: attr(data-srg-empty)` and
 * has no idea a wrapper reads differently from a cell.
 */
export const emptyDropTargetLabel = (component: Component): string | null => {
  if (hasOptOut(component)) return null;
  if (VOID_TAGS.has(tagOf(component))) return null;
  if (TEXTUAL_TYPES.has(typeOf(component))) return null;
  if (component.components().length > 0) return null;
  if (contentOf(component)) return null;
  if (!acceptsChildren(component)) return null;

  // The one page-level case: an empty document is the first thing a new designer
  // sees, and "Drop into Body" is not an instruction.
  if (typeOf(component) === "wrapper") return "Drag a block here to start";

  /**
   * `getName()` derives from `name`, then the type, then the tag, and bottoms out
   * at "Box", so in practice it always answers something — and it answers the same
   * thing the Layers panel shows, which is the point: the label in the canvas and
   * the row in the tree name the component identically. The fallback is kept only
   * so a component that somehow reports nothing gets copy rather than a dangling
   * preposition.
   */
  const name = component.getName?.() || "";
  return name ? `Drop into ${name}` : "Drop something here";
};

/**
 * The placeholder for an empty text component, or `null`.
 *
 * Deliberately not folded into {@link emptyDropTargetLabel}: a text component
 * wants Notion's treatment — a low-contrast hint sitting exactly where the real
 * text will, inheriting its alignment — not a dashed box.
 */
export const emptyTextLabel = (component: Component): string | null => {
  if (hasOptOut(component)) return null;
  if (typeOf(component) !== "text") return null;
  if (component.components().length > 0) return null;
  if (contentOf(component)) return null;

  // A heading says what it is; body copy gets an instruction. `getName()` reports
  // "Text" for both, so the tag is the only thing that tells them apart.
  if (/^h[1-6]$/.test(tagOf(component))) return "Heading";

  const name = component.getName?.() || "";
  return /heading|title/i.test(name) ? name : "Write something…";
};
