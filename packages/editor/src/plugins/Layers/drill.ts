/**
 * Drilling into a block: the two bits of view state the Layers panel keeps.
 *
 * ## The problem
 *
 * `groupChildren` makes a block read as **one row** — the whole point, since the
 * RSVP block alone is about twenty nodes and nobody scrolls that to find a
 * section. But a block with no *nested* blocks then has nothing to show at all:
 * the Cover block is eleven named components (Container, Audio, Backdrop,
 * Background, Content, Event, Addressed to → Guest name, Actions, Close Button)
 * behind a permanently closed leaf row.
 *
 * So there are two things a row can be, and this module holds both:
 *
 * | Bit | Means | Set by |
 * |----------|--------------------------------------------|------------------------------|
 * | `revealed`| show the real internals, not the summary   | the chevron, or canvas selection |
 * | `drilled` | *and* let them be re-ordered in the panel  | double-clicking the row only |
 *
 * ## Why they are two bits and not one
 *
 * Because only one of them may be reachable by accident. `revealed` follows the
 * canvas selection, so a customer who clicks a line of text inside the Cover block
 * gets a Layers panel that shows where they are — and that must **not** hand them
 * the ability to rearrange the block, which is the exact accident the lock exists
 * to prevent. `drilled` is therefore reachable by one deliberate gesture and
 * nothing else, and it is dropped again the moment the selection leaves the block.
 *
 * ## Why a `WeakMap` and not a property on the component
 *
 * `avoidDefaults: true` is set in `DEFAULT_EDITOR_OPTIONS`, so *anything* set on a
 * component is a non-default and is serialized into `invitations.data` on the next
 * save. A view mode expressed as model state would leak into the saved document —
 * and, through `serializeBlock`, into blocks sold on the marketplace. GrapesJS's
 * own `open` gets away with it only because `Component.toJSON` explicitly deletes
 * it. See `docs/features/block-locking.md` for the long version.
 *
 * That is also why `drilled` is not implemented by flipping `draggable` back to
 * true for the duration: nothing here writes a component, so "the drill ends when
 * you leave the block" is structurally true rather than a handler that has to
 * fire. The drag gate that reads {@link drilledAncestor} lives in the panel's own
 * drag code instead.
 *
 * Pure and dependency-free, like its neighbour `blocks/lock.ts`, and deliberately
 * loose about its parameter types for the same reason: the same functions are
 * called with live GrapesJS objects in the app and with plain fakes in the tests.
 */

import { isGroupBoundary } from "../../blocks/lock";

/**
 * Fired on the editor whenever either bit changes, with no payload.
 *
 * One event for the whole panel rather than one per row, because a single drill
 * changes several rows at once (the block's, and every descendant that appears
 * beneath it) and the rows that did not change re-read an identical value and
 * bail out of their `setState`. Reuses the editor's own bus rather than
 * introducing a second one, the way `BLOCK_SAVE_REQUEST_EVENT` does.
 */
export const LAYER_DRILL_EVENT = "layer:drill";

type DrillState = {
  revealed: Set<string>;
  drilled: Set<string>;
};

/** Anything that walks like a GrapesJS `Component` for this module's purposes. */
type NodeLike = {
  getId?: () => string;
  parent?: () => unknown;
};

/** The slice of the editor this module touches. */
type Bus = {
  trigger?: (event: string, ...args: unknown[]) => unknown;
};

/**
 * Keyed on the editor so two editors on one page cannot see each other's state,
 * and *weakly* so a torn-down editor takes its state with it — `resetDrill` on
 * `load` covers the reused-editor case, this covers the discarded one.
 */
const states = new WeakMap<object, DrillState>();

const stateOf = (editor: unknown): DrillState => {
  const key = editor as object;
  let state = states.get(key);
  if (!state) {
    state = { revealed: new Set(), drilled: new Set() };
    states.set(key, state);
  }
  return state;
};

const notify = (editor: unknown) => {
  (editor as Bus)?.trigger?.(LAYER_DRILL_EVENT);
};

const idOf = (component: unknown): string | null => {
  const node = component as NodeLike;
  return typeof node?.getId === "function" ? node.getId() : null;
};

const parentOf = (component: unknown): unknown => {
  const node = component as NodeLike;
  return typeof node?.parent === "function" ? node.parent() : null;
};

/** Toggles one id in one set, and reports whether anything actually changed. */
const apply = (
  set: Set<string>,
  id: string | null,
  value: boolean,
): boolean => {
  if (!id) return false;
  if (value === set.has(id)) return false;
  if (value) set.add(id);
  else set.delete(id);
  return true;
};

/** Whether `component`'s row shows its real internals rather than the block summary. */
export const isRevealed = (editor: unknown, component: unknown): boolean =>
  stateOf(editor).revealed.has(idOf(component) ?? "");

export const setRevealed = (
  editor: unknown,
  component: unknown,
  value: boolean,
): void => {
  if (apply(stateOf(editor).revealed, idOf(component), value)) notify(editor);
};

/** Whether `component`'s internals may currently be re-ordered from the panel. */
export const isDrilled = (editor: unknown, component: unknown): boolean =>
  stateOf(editor).drilled.has(idOf(component) ?? "");

/**
 * Drilling in implies revealing — you cannot re-order rows you cannot see.
 * Drilling *out* deliberately does not un-reveal: closing the escape hatch is not
 * a reason to also collapse what the designer was looking at.
 */
export const setDrilled = (
  editor: unknown,
  component: unknown,
  value: boolean,
): void => {
  const state = stateOf(editor);
  const id = idOf(component);
  let changed = apply(state.drilled, id, value);
  if (value) changed = apply(state.revealed, id, true) || changed;
  if (changed) notify(editor);
};

/** Flips {@link isDrilled} and returns the value it landed on. */
export const toggleDrilled = (editor: unknown, component: unknown): boolean => {
  const next = !isDrilled(editor, component);
  setDrilled(editor, component, next);
  return next;
};

/**
 * Every group boundary strictly **above** `component`, nearest first.
 *
 * Strictly above, because the boundaries above a component are the ones *hiding*
 * it. `closestGroupBoundary` deliberately answers inclusively — it powers the
 * unlock button, which must act on the block you selected — and reusing it here
 * would reveal a block merely because someone clicked it.
 */
const boundariesAbove = (component: unknown): unknown[] => {
  const found: unknown[] = [];
  let current = parentOf(component);
  while (current) {
    if (isGroupBoundary(current)) found.push(current);
    current = parentOf(current);
  }
  return found;
};

/**
 * Reveals every block between `component` and the root, so selecting a node on
 * the canvas makes the Layers tree show where you are.
 *
 * Reveal only — never drill. Two blocks deep (a bound field inside a Rekening
 * card inside the gift block) reveals both, because revealing only the nearest
 * would leave the row still hidden inside a collapsed grandparent.
 *
 * This also settles a standing oddity: GrapesJS's `LayerManager.componentChanged`
 * already sets `open: true` up the whole parent chain on canvas selection, so the
 * block row was being marked open while rendering no children — the panel
 * disagreeing with the canvas about what is selected.
 */
export const revealAncestors = (editor: unknown, component: unknown): void => {
  const { revealed } = stateOf(editor);
  let changed = false;
  for (const block of boundariesAbove(component)) {
    changed = apply(revealed, idOf(block), true) || changed;
  }
  if (changed) notify(editor);
};

/**
 * The nearest block at or above `component` that is currently drilled, else
 * `null`. The drag gate asks this of both ends of a candidate move: same answer,
 * non-null, and the move is happening inside one drilled block.
 */
export const drilledAncestor = <T>(editor: unknown, component: T): T | null => {
  const { drilled } = stateOf(editor);
  let current: unknown = component;
  while (current) {
    const id = idOf(current);
    if (id && isGroupBoundary(current) && drilled.has(id)) return current as T;
    current = parentOf(current);
  }
  return null;
};

/**
 * Ends every drill that does not contain `component` — "leaving a block locks it
 * again". Pass `null` (nothing selected) to end all of them.
 *
 * Compares ids rather than components so it never needs to resolve an id back to
 * a live node, which matters because a drilled block may have been deleted since.
 * Revealed rows are left alone: what you were looking at is not what you were
 * allowed to move.
 */
export const undrillOutside = (editor: unknown, component: unknown): void => {
  const { drilled } = stateOf(editor);
  if (!drilled.size) return;

  const keep = new Set<string>();
  let current: unknown = component;
  while (current) {
    const id = idOf(current);
    if (id && isGroupBoundary(current)) keep.add(id);
    current = parentOf(current);
  }

  let changed = false;
  for (const id of [...drilled]) {
    if (!keep.has(id)) changed = apply(drilled, id, false) || changed;
  }
  if (changed) notify(editor);
};

/**
 * Drops all view state. Bound to `load`, because component ids are only unique
 * within a document — carrying a revealed id across a project load would open an
 * unrelated row in the new one.
 */
export const resetDrill = (editor: unknown): void => {
  const state = stateOf(editor);
  if (!state.revealed.size && !state.drilled.size) return;
  state.revealed.clear();
  state.drilled.clear();
  notify(editor);
};
