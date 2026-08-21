import type { Component, Editor, Plugin } from "grapesjs";
import { BLOCK_CATEGORY_LAYOUT } from "../../blocks/categories";
import { boxDefinition } from "./box";

/**
 * The box: a plain `<div>` to drop, and a button that puts one *around* what you
 * have already got.
 *
 * The three existing Layout blocks are all opinionated — Columns reconciles cells
 * against a trait, Repeat renders one item N times, Scroll snap is a self-contained
 * scroll port. None of them is the thing a designer reaches for most: a container
 * to group a few elements so they can be positioned, styled or animated as a unit.
 *
 * The block alone would not have been enough. The operation actually wanted is
 * usually *wrap what is already there*, and doing that with a bare block means
 * dropping an empty div and then dragging each element into it — a gesture GrapesJS
 * makes hard at the best of times, and harder when the target is a heading already
 * positioned inside a section. Hence {@link WRAP_IN_BOX_COMMAND}.
 *
 * See `./box.ts` for why a box carries no classes and is not a component type.
 */

/** Wraps the selected component in a new {@link boxDefinition}. */
export const WRAP_IN_BOX_COMMAND = "core:wrap-in-box";

/** A rounded square, the same visual language as the Columns tile beside it. */
const BOX_MEDIA = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`;

/**
 * Whether wrapping `component` would produce a tree GrapesJS considers legal.
 *
 * A button that yields an invalid tree is worse than no button — the rule
 * `PluginGeneral` already applies to the lock ("everywhere else there is no lock
 * to undo, and a button that does nothing is worse than no button"). Three
 * refusals, and each one is a real component in this codebase:
 *
 * 1. **The page wrapper**, and anything else with no parent. There is nothing
 *    above the page to put a box into. Same guard `SAVE_AS_BLOCK_COMMAND` uses.
 *
 * 2. **A component whose `draggable` restricts where it may live.** A Columns cell
 *    declares `draggable: ".srg-layout-row"`, so it is not a legal child of a plain
 *    div; a box holding one would be a tree the editor itself refuses to build by
 *    drag, sitting in the document because a button built it instead.
 *
 *    This is also what enforces the **block lock**, and deliberately so rather than
 *    by a second check: `LOCK_PROPS` sets `draggable: false` across a block's
 *    internals, so a customer cannot re-parent a designer's heading out of the
 *    cover block — while the block *itself* stays draggable, so wrapping a whole
 *    locked block, which restructures nothing inside it, still works. A designer
 *    who wants to restructure the internals unlocks first, with the padlock button
 *    sitting next to this one. It covers a repeat's template item for free, which
 *    [ADR 0014] says is never unlockable.
 *
 * 3. **A parent that will not accept a plain div.** A Columns row declares
 *    `droppable: ".srg-layout-col"`. Asked of `Components.canMove` rather than
 *    reimplemented, so selector, array and predicate forms all answer correctly.
 */
export const canWrapInBox = (editor: Editor, component: Component): boolean => {
  if (component.get("type") === "wrapper") return false;

  const parent = component.parent();
  if (!parent) return false;

  const draggable = component.get("draggable");
  if (draggable !== undefined && draggable !== true) return false;

  return editor.Components.canMove(parent, boxDefinition()).result;
};

export const GjsPluginBox: Plugin = (editor) => {
  /**
   * Re-parent, never clone.
   *
   * `append` removes the model from its old collection first, so the component's
   * **identity survives** — and with it the component id that any style rule the
   * designer wrote is keyed on. Rebuilding it through `toJSON()` would orphan every
   * one of those rules, silently: the markup would look identical and the styling
   * would be gone. `__srgSyncCells` in `Columns/grapesjs-plugin.ts` depends on the
   * same guarantee when it collapses four columns into two.
   */
  editor.Commands.add(WRAP_IN_BOX_COMMAND, {
    /**
     * ⚠️ **`noStop`, and no `stop()` — or this button works exactly once.**
     *
     * GrapesJS treats a command as stateful unless told otherwise. `callRun` does
     * `Commands.active[id] = result` **after** `run` returns, and `isActive` is a
     * `hasOwnProperty` check — so the key lands whatever the run returned. The next
     * `runCommand` then hits `if (!this.isActive(id) || …)` and is swallowed in
     * silence: the button stays on the toolbar, the click is delivered, the command
     * never runs.
     *
     * Calling `Commands.stop(id)` from inside `run` — the obvious fix, and the one
     * `PluginGeneral` used to carry — cannot work: `callStop` deletes the key and
     * `callRun` re-adds it a moment later, on the very next line.
     *
     * `noStop: true` is the supported way to say "this is a one-shot action, not a
     * mode", and it skips the bookkeeping entirely. There is nothing to stop here:
     * wrapping is instantaneous and leaves no state behind.
     */
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const target = options?.component ?? em.getSelected();
      // Re-checked here, not only on the button: a command is reachable by
      // keybinding and by other code, and the toolbar calls it with `{ event }`
      // alone, so the selection is what it acts on.
      if (!target || !canWrapInBox(em, target)) return;

      const parent = target.parent();
      // `at` the target's own index, so the box lands exactly where it was and the
      // order of everything around it is untouched.
      const [box] = parent!.append(boxDefinition(), { at: target.index() });
      if (!box) return;

      box.append(target);
      em.select(box);
    },
  });

  /**
   * ⚠️ **No toolbar button.** `WRAP_IN_BOX_COMMAND` used to be appended to — and
   * removed from — `component.get("toolbar")` on every selection, because a
   * component's answer to `canWrapInBox` changes mid-session (locking a block
   * sets `draggable: false` across its internals).
   *
   * That churn is gone with the floating toolbar (ADR 0028), and so is the class
   * of bug it existed to avoid: `components/ComponentMenu` asks `canWrapInBox`
   * when a menu **opens**, so the answer cannot be stale and there is nothing to
   * take away again.
   */

  editor.BlockManager.add("srg-box-1", {
    category: BLOCK_CATEGORY_LAYOUT,
    label: "Box",
    // Land on it ready to style. No `activate`: that opens the RTE, and there is
    // no text here to edit.
    select: true,
    media: BOX_MEDIA,
    content: boxDefinition(),
  });
};
