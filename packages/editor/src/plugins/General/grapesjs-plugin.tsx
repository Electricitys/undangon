import type { Component, Plugin } from "grapesjs";
import {
  closestGroupBoundary,
  isSubtreeLocked,
  setSubtreeLocked,
} from "../../blocks/lock";

/** Opens the "save this selection as a block" flow. */
export const SAVE_AS_BLOCK_COMMAND = "core:save-as-block";

/** Flips a block's internals between fixed-in-place and freely editable. */
export const TOGGLE_BLOCK_LOCK_COMMAND = "core:toggle-block-lock";

/**
 * Fired with `{ component }` when the command runs.
 *
 * The command deliberately does **not** save anything. Saving a block needs a
 * title, a role and a network call, none of which belong to `packages/editor` —
 * so this package owns the gesture (a toolbar button on every component) and the
 * app owns the dialog, exactly the way the asset manager is split. If no listener
 * is mounted the button is simply inert rather than broken.
 */
export const BLOCK_SAVE_REQUEST_EVENT = "block:save-request";

/** Inline SVG, because a GrapesJS toolbar item's `label` is an HTML string. */
const SAVE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/></svg>`;

/** A closed padlock. The button is the key, so it reads the same in both states. */
const LOCK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`;

type ToolbarItem = { command?: unknown; label?: string; attributes?: Record<string, unknown> };

export const GjsGeneralPlugin: Plugin = (editor) => {
  // Note: `core:preview` is owned by the editor provider (wires `onPreview`);
  // do not re-register it here or it will silently shadow that handler.

  /**
   * ⚠️ **`noStop` on both commands, and no `stop()` — or each button fires once
   * per editor session and then goes quiet.**
   *
   * GrapesJS treats a command as stateful unless told otherwise. `callRun` sets
   * `Commands.active[id] = result` **after** `run` returns and `isActive` is a
   * `hasOwnProperty` check, so the key lands whatever was returned; the next
   * `runCommand` hits `if (!this.isActive(id) || …)` and is swallowed in silence.
   * The button stays on the toolbar and the click is delivered — nothing happens.
   *
   * `Commands.stop(id)` from inside `run` was what these two used to do, and it
   * cannot work: `callStop` deletes the key and `callRun` re-adds it on the very
   * next line. `noStop: true` skips the bookkeeping, which is the honest
   * description of both — a one-shot action, not a mode.
   */
  editor.Commands.add(SAVE_AS_BLOCK_COMMAND, {
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const component = options?.component ?? em.getSelected();
      if (component) em.trigger(BLOCK_SAVE_REQUEST_EVENT, { component });
    },
  });

  /**
   * The key to the lock.
   *
   * A block's internals are fixed in place so a customer editing a line of text
   * cannot drag it out of the block — but a designer sometimes genuinely needs to
   * restructure one, and a lock with no key is a trap. This is that key.
   *
   * It resolves **upward**: run it on any node inside a block and it acts on the
   * block, so the button can sit on the very element the user just found they
   * could not move.
   */
  editor.Commands.add(TOGGLE_BLOCK_LOCK_COMMAND, {
    // See the note above: without this the padlock unlocks a block once and then
    // refuses to lock it again, which is the worse half of the two.
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const selected = options?.component ?? em.getSelected();
      const block = selected ? closestGroupBoundary(selected) : null;
      if (block) setSubtreeLocked(block, !isSubtreeLocked(block));
    },
  });

  /**
   * Add the button to whatever the designer has selected.
   *
   * Done on selection rather than on component type registration because the
   * toolbar is per-instance and every type builds its own default — appending
   * here reaches components this package has never heard of, which is the whole
   * marketplace's worth of them.
   */
  editor.on("component:selected", (component: Component) => {
    // The page wrapper is not a section; "save the entire page as a block" is
    // what a template already is.
    if (component.get("type") === "wrapper" || !component.parent()) return;

    const toolbar = (component.get("toolbar") ?? []) as ToolbarItem[];
    const has = (command: string) =>
      toolbar.some((item) => item.command === command);

    const added: ToolbarItem[] = [];

    if (!has(SAVE_AS_BLOCK_COMMAND)) {
      added.push({
        command: SAVE_AS_BLOCK_COMMAND,
        label: SAVE_ICON,
        attributes: { title: "Save as block" },
      });
    }

    // Only inside a block — everywhere else there is no lock to undo, and a
    // button that does nothing is worse than no button.
    const block = closestGroupBoundary(component);
    if (block && !has(TOGGLE_BLOCK_LOCK_COMMAND)) {
      added.push({
        command: TOGGLE_BLOCK_LOCK_COMMAND,
        label: LOCK_ICON,
        attributes: { title: "Lock / unlock block structure" },
      });
    }

    if (!added.length) return;

    // `set` is typed for known component properties only; `toolbar` is one of
    // GrapesJS's own but is not in the public `ComponentProperties` map.
    component.set("toolbar" as never, [...toolbar, ...added] as never);
  });
};
