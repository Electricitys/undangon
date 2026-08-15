/**
 * Group boundaries, and the lock that makes a block behave like one thing.
 *
 * ## The problem
 *
 * Every node inside a runtime block is an ordinary GrapesJS component, so the
 * commonest interaction a customer has — reach into the RSVP block to retype a
 * line — is one slipped pointer away from the most destructive one: dragging that
 * line out of the block entirely. The block reads as one object and behaves as
 * forty. The same forty flood the Layers panel; the RSVP block alone is about
 * twenty rows.
 *
 * ## The shape of the fix
 *
 * A block's internals are **permanently fixed in place while staying selectable,
 * stylable and editable**. That is the Webflow/Framer treatment, not Illustrator's
 * isolation mode: there is no mode to enter or leave, because "can I move this?"
 * is a property of the thing, not of what the user is currently doing.
 *
 * Three properties, and the three that are conspicuously absent matter as much:
 *
 * | Set                  | Left alone                                        |
 * |----------------------|---------------------------------------------------|
 * | `draggable: false`   | `selectable` — clicking internals is the point     |
 * | `removable: false`   | `editable` — text must still open the RTE          |
 * | `copyable: false`    | `stylable` — styling internals is the point        |
 *
 * `draggable: false` closes every door at once: `Components.canMove` gates the
 * Layers-panel drag, the canvas sorter gates on the same value, and GrapesJS only
 * adds the `tlb-move` toolbar button when `draggable` is truthy — so the move
 * handle *disappears* rather than appearing and silently refusing.
 *
 * ## Two flags this deliberately does not use
 *
 * - **`locked`** reads like the obvious choice and is not. GrapesJS renders it as
 *   a `no-pointer` class — `pointer-events: none` — so a locked node cannot be
 *   clicked at all and its text stops being editable. `locked` means "invisible to
 *   interaction", not "fixed in place".
 * - **`layerable: false`** would collapse the Layers tree for free, but
 *   `LayerManager.getComponents` filters on it *without recursing past a rejected
 *   node* — so hiding a block's wrapper divs would also hide the nested account
 *   cards that must stay visible. The collapse is a view concern and lives in
 *   {@link groupChildren} instead.
 *
 * This module is pure and dependency-free, like its neighbour `validate.ts`, and
 * walks the same open `ComponentDefinition` shape.
 */

import type { ComponentDefinition } from "./types";

import { isCollectionItem } from "./collection-item";

/**
 * Marks a component as a **group boundary**: it shows as a single row in the
 * Layers panel, and it is where {@link lockDefinitions} stops descending.
 *
 * One property serves two populations, which is the point — the Layers panel and
 * the lock must never disagree about what counts as a group:
 *
 * - **Block roots** set it in their *type defaults*, so it is derived and costs
 *   nothing in saved data.
 * - **Designer-created groups** would set it on the instance, where it is real,
 *   persisted, authored data.
 */
export const SRG_GROUP_PROP = "srgGroup";

/** The properties the lock owns. Nothing else in this module writes a component. */
export const LOCK_PROPS = {
  draggable: false,
  removable: false,
  copyable: false,
} as const;

/** Anything that exposes the two properties this module reads. */
type GroupLike = {
  get?: (key: string) => unknown;
  [key: string]: unknown;
};

/**
 * Whether `subject` is a group boundary.
 *
 * Accepts both a live GrapesJS `Component` (which answers through `get`) and a
 * plain definition object (which answers by key), because the same question is
 * asked at type-registration time and again on every Layers render.
 */
export const isGroupBoundary = (subject: unknown): boolean => {
  if (!subject || typeof subject !== "object") return false;
  const candidate = subject as GroupLike;
  if (typeof candidate.get === "function") {
    return candidate.get(SRG_GROUP_PROP) === true;
  }
  return candidate[SRG_GROUP_PROP] === true;
};

const childDefinitions = (def: ComponentDefinition): ComponentDefinition[] | null =>
  Array.isArray(def.components)
    ? (def.components as ComponentDefinition[])
    : null;

/**
 * Stamps {@link LOCK_PROPS} through a definition tree, returning a **new** tree.
 *
 * Non-mutating because a block plugin's definitions are module-level literals
 * shared by every instance and, in the gift block's case, by two call sites —
 * mutating one would be a spooky action at a distance the next reader cannot see.
 *
 * **Descent stops at a nested group boundary.** A nested block is a block: it
 * keeps its own mobility (a designer must still be able to add, reorder and
 * delete rekening cards), and its own internals are already locked by its own
 * type definition. Without this rule, locking the gift block would freeze the
 * account cards inside it and quietly break the feature.
 *
 * A node that already declares one of the lock properties keeps its own value, so
 * a block can opt a single child back out without opting out of the helper.
 */
const lockOne = (def: unknown): unknown => {
  if (!def || typeof def !== "object") return def;

  // A nested block: leave it entirely alone, internals included.
  if (isGroupBoundary(def)) return def;

  const node = def as ComponentDefinition;
  const children = childDefinitions(node);

  return {
    ...LOCK_PROPS,
    ...node,
    ...(children ? { components: children.map(lockOne) } : {}),
  };
};

/**
 * Generic in the element type so the caller's own definitions flow straight
 * through. Each block plugin writes definitions typed against **grapesjs**'s
 * `ComponentDefinition`, which is a different (and stricter) type than the open
 * one this package uses for the fragment format; returning `T[]` means wrapping
 * an array in this helper never changes what `Components.addType` sees.
 */
export const lockDefinitions = <T>(defs: T[]): T[] => defs.map(lockOne) as T[];

/** Anything that walks like a GrapesJS `Component` for the purposes of a tree walk. */
type ComponentLike = {
  get: (key: string) => unknown;
  set?: (props: Record<string, unknown>, opts?: Record<string, unknown>) => unknown;
  parent?: () => unknown;
  components: () => { map: <T>(fn: (cmp: never) => T) => T[] } | unknown;
};

const childComponents = (cmp: unknown): unknown[] => {
  const candidate = cmp as Partial<ComponentLike>;
  if (typeof candidate?.components !== "function") return [];
  const collection = candidate.components();
  if (!collection) return [];
  // Backbone collections expose `map`; a plain array does too.
  const mapped = collection as { map?: (fn: (c: unknown) => unknown) => unknown[] };
  return typeof mapped.map === "function" ? mapped.map((child) => child) : [];
};

/**
 * The rows the Layers panel should show beneath `component`.
 *
 * For an ordinary component this is just `fallback` — whatever GrapesJS already
 * computed, `layerable` filtering and `delegate.layer` redirection included.
 *
 * For a **group boundary** it is the nearest group-boundary descendants: the walk
 * descends through structural nodes and stops at the first boundary on each
 * branch. So the gift block renders as
 *
 * ```
 * Kado Digital
 * ├─ Rekening
 * └─ Rekening
 * ```
 *
 * rather than the fifteen wrapper divs between them. A block with no nested
 * blocks yields `[]` and renders as a single leaf row, which is the whole point.
 *
 * This is a **view** filter. It reads the tree and writes nothing, so it cannot
 * touch the undo stack and cannot reach the saved project.
 */
export const groupChildren = <T>(component: unknown, fallback: T[]): T[] => {
  if (!isGroupBoundary(component)) return fallback;

  const found: T[] = [];

  const walk = (parent: unknown) => {
    for (const child of childComponents(parent)) {
      if (isGroupBoundary(child)) found.push(child as T);
      else walk(child);
    }
  };

  walk(component);
  return found;
};

/**
 * The block a component belongs to: itself if it is one, else the nearest
 * ancestor that is. `null` for anything outside a block.
 *
 * This is what lets the unlock button live on the *thing the user clicked* — you
 * select the heading you cannot move, and the button offers to unlock the block
 * that is holding it.
 */
export const closestGroupBoundary = <T>(component: T): T | null => {
  let current: unknown = component;
  while (current) {
    if (isGroupBoundary(current)) return current as T;
    const parent = (current as Partial<ComponentLike>).parent;
    current = typeof parent === "function" ? parent.call(current) : null;
  }
  return null;
};

/**
 * Whether `root`'s own internals are currently locked.
 *
 * Answers from the first structural descendant rather than from a flag on the
 * root, so there is no second copy of the truth to drift: what the walk sets is
 * exactly what the walk reads.
 */
export const isSubtreeLocked = (root: unknown): boolean => {
  for (const child of childComponents(root)) {
    if (isGroupBoundary(child)) continue;
    // A collection item is *always* `draggable: false` — see `collection-item.ts`. It
    // therefore says nothing about whether the block is locked, and answering from it
    // would make every repeat-bearing block report "locked" for ever, so the button
    // would offer to unlock something already unlocked.
    if (isCollectionItem(child)) continue;
    return (child as ComponentLike).get("draggable") === false;
  }
  return true;
};

/**
 * Flips the lock across a block's internals.
 *
 * **This persists**, and that is deliberate. An unlock is an authoring decision —
 * "this block's structure is mine to change now" — not a transient view mode, so
 * it belongs in the document the way any other edit does. Three consequences,
 * all of them wanted: it survives a reload, it is undoable with Cmd+Z, and a
 * block saved to the marketplace carries its lock to whoever buys it.
 *
 * The walk stops at nested boundaries for the same reason {@link lockDefinitions}
 * does: a nested block manages its own internals.
 */
export const setSubtreeLocked = (root: unknown, locked: boolean): void => {
  const props = locked
    ? LOCK_PROPS
    : { draggable: true, removable: true, copyable: true };

  const walk = (parent: unknown) => {
    for (const child of childComponents(parent)) {
      if (isGroupBoundary(child)) continue;

      /**
       * ⚠️ **A collection's template item is never unlocked.**
       *
       * This is the one exception to "an unlock is the designer's to make", and it is
       * here because the accident it prevents is unrecoverable rather than merely
       * annoying. A `data-collection` holds exactly one item; delete it and the block is
       * dead permanently — `rebuildChildrenFromCollection` early-returns when
       * `totalItems === children.length`, so zero of both never self-heals, and the next
       * save emits `components: [undefined]`.
       *
       * Without this the protection was one click from gone: the unlock branch handed
       * `{ draggable: true, removable: true, copyable: true }` to every descendant, and
       * the gallery's grid is deliberately unlocked, so the walk went straight through it
       * into the collection.
       *
       * The walk still **descends** — the row's contents stay editable, which is the
       * whole point of protecting the container rather than the subtree.
       *
       * Second-order benefit: this walk also reaches the rendered clone rows, and only
       * `locked`, `layerable` and `__data_values` are per-instance symbol overrides — so
       * writes to a clone propagate back to the template. Skipping items removes that
       * path too.
       */
      (child as ComponentLike).set?.(
        isCollectionItem(child) ? { ...LOCK_PROPS } : { ...props },
      );
      walk(child);
    }
  };

  walk(root);
};
