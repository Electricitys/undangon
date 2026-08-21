import type { Component, Plugin } from "grapesjs";
import {
  closestGroupBoundary,
  isSubtreeLocked,
  setSubtreeLocked,
} from "../../blocks/lock";
import { componentActions } from "../../components/ComponentMenu/component-actions";
import { isClaimedCombo, isTextEntry } from "./hotkeys";

/** Opens the "save this selection as a block" flow. */
export const SAVE_AS_BLOCK_COMMAND = "core:save-as-block";

/** Flips a block's internals between fixed-in-place and freely editable. */
export const TOGGLE_BLOCK_LOCK_COMMAND = "core:toggle-block-lock";

/** Copies the selection and drops the copy in beside it. */
export const DUPLICATE_COMMAND = "core:duplicate";

/** What the menus advertise, and what `Keymaps` binds. */
export const DUPLICATE_SHORTCUT = "⌘D";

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
   * Duplicate, as a command so the menus and the keymap run one thing.
   *
   * ⚠️ `noStop: true`, for the reason spelled out above.
   *
   * **The availability question is asked, not re-answered.** `componentActions`
   * is the same oracle the three menus consult, and its `canDuplicate` is
   * `!isRoot && !!component.get("copyable")` — which is already exactly "except
   * locked components", because `LOCK_PROPS` sets `copyable: false` across a
   * locked block's internals. It covers a repeat's template item for free
   * ([ADR 0014]) and the page wrapper too. A second copy of that rule here is
   * how the keyboard and the menu would come to disagree.
   *
   * `tlb-clone` — `core:copy` then `core:paste` — is what the menu already runs.
   * Styling survives it: `Component.clone()` copies every `#<id>` rule onto the
   * new id, and `CssComposer.getRules` matches on the selector across the whole
   * collection, so `:hover` states and per-device media variants come along. A
   * duplicated element keeps the positions designer mode wrote for each viewport.
   */
  editor.Commands.add(DUPLICATE_COMMAND, {
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const component = options?.component ?? em.getSelected();
      if (!component) return;
      if (!componentActions(em, component).canDuplicate) return;

      em.select(component);
      em.runCommand("tlb-clone");
    },
  });

  /**
   * ⌘D / Ctrl+D.
   *
   * Four things make this safe, and each was verified against `grapesjs@0.23.2`
   * rather than assumed:
   *
   * - **`prevent: true` really does suppress the browser's bookmark dialog**, even
   *   for a key pressed with focus inside the canvas. `FrameView` re-dispatches
   *   canvas key events into the top document as a synthetic copy carrying
   *   `_parentEvent`, and `CanvasView.preventDefault` calls `preventDefault()` on
   *   both the copy and the original.
   * - **It fires from the canvas at all**, for the same reason: keymaster binds the
   *   top document, and the frame forwards to it.
   * - **It cannot fire mid-typing.** `Keymaps.add` wraps every handler in
   *   `!em.isEditing() && !Canvas.isInputFocused()`.
   * - **It is the first keymap this repo registers.** Everything else in the editor
   *   is GrapesJS' own default set, including the bare letters `a`/`s`/`w`/`d` for
   *   selection navigation — see `docs/features/editor-user-flow.md`, which is the
   *   first place any of that is written down.
   */
  /**
   * ⚠️ **A keymap id must never be one of GrapesJS' own**, however natural it reads.
   *
   * `Keymaps.add` begins `const pk = this.keymaps[id]; pk && this.remove(id)`, and
   * `KeymapsModule.onLoad` installs the default set **after** plugins have
   * initialised. So registering under a default's id does not extend it — the
   * default arrives later and silently removes *yours*. Binding Escape as
   * `core:component-exit` (the id GrapesJS uses for its `a` binding) looked
   * correct, type-checked, and did nothing at all; `a` kept working, which made it
   * read as "Escape is not supported" rather than as a collision.
   *
   * Hence the `srg:` prefix. The **command** ids below are GrapesJS-style on
   * purpose — those are ours and collide with nothing.
   */
  /**
   * ## ⚠️ Ctrl/⌘+D is refused to the browser in the **capture** phase, always
   *
   * The reported symptom was Ctrl+D opening Chrome's bookmark dialog instead of
   * duplicating. `Keymaps.add`'s own `prevent: true` should stop that, and it is
   * where the fragility is:
   *
   * ```js
   * const ableTorun = !em.isEditing() && !editor.Canvas.isInputFocused();
   * if (ableTorun || opts.force) {
   *   opts.prevent && canvasView?.preventDefault(e);
   * ```
   *
   * The `preventDefault` sits **inside** the gate and runs in keymaster's
   * bubble-phase listener on `document`. So it is conditional on a focus test we
   * do not control, and it is the last listener before the browser acts. Whenever
   * that test says "the user is typing" — which it does for any focused element
   * outside `['body', 'button', 'a', 'input[type=checkbox]', 'input[type=radio]']`,
   * so a `<div tabindex>`, a `[role=menuitem]`, a Layers row — the shortcut is
   * skipped *and so is the prevent*, and the browser bookmarks the editor.
   *
   * This listener answers only the narrow question the browser cares about, and
   * answers it unconditionally: **capture phase, both documents, one combo.** It
   * runs before keymaster either way, so the duplicate still comes from the keymap
   * below and this cannot double-fire.
   *
   * ⚠️ It deliberately does **not** reimplement the focus test for the *action* —
   * that stays GrapesJS'. Two focus tests disagreeing is worse than one being
   * strict. What it does add is `isTextEntry`, so Ctrl+D inside a real text field
   * still reaches the browser: somebody bookmarking while their cursor sits in a
   * style input is not our key to take.
   *
   * The frame needs its own listener because the canvas is a real iframe: its
   * keydown never reaches the top document natively, and the synthetic copy
   * GrapesJS forwards is dispatched on the `<iframe>` element — too late to
   * prevent the original's default from the top document alone.
   */
  const claimBrowserCombo = (event: KeyboardEvent) => {
    if (!isClaimedCombo(event)) return;
    if (isTextEntry(event.target)) return;
    event.preventDefault();
  };

  if (typeof document !== "undefined") {
    document.addEventListener("keydown", claimBrowserCombo, true);
  }
  editor.on(
    "canvas:frame:load",
    ({ window: frameWindow }: { window?: Window }) => {
      frameWindow?.document?.addEventListener("keydown", claimBrowserCombo, true);
    },
  );

  /**
   * ## Drop GrapesJS' bare-letter navigation
   *
   * `a` / `s` / `d` / `w` select parent / next / previous / first child with **no
   * modifier**. Measured in the running editor: `Canvas.isInputFocused()` returns
   * `false` after a canvas click *and* after a panel-button click, so these are
   * live in ordinary use — pressing `d` with focus on a toolbar button steps the
   * selection into a child with nothing on screen to explain why. On a design
   * surface that is a footgun, and `Escape` already does select-parent with a key
   * nobody hits by accident.
   *
   * Removed by id, which works because those ids are GrapesJS' own — the mirror of
   * why *ours* must be namespaced (see the note below).
   *
   * ⚠️ **On `load`, not during plugin init**, and the e2e is what caught it.
   * `KeymapsModule.onLoad` installs the default set *after* plugins have
   * initialised — the same ordering that makes registering under a core id
   * useless. So removing during init removes nothing, `onLoad` then adds them, and
   * the letters stay live. Same trap, opposite direction.
   */
  editor.on("load", () => {
    [
      "core:component-exit",
      "core:component-next",
      "core:component-prev",
      "core:component-enter",
    ].forEach((id) => editor.Keymaps.remove(id));
  });

  editor.Keymaps.add(
    "srg:duplicate",
    "⌘+d, ctrl+d",
    (ed) => ed.runCommand(DUPLICATE_COMMAND),
    { prevent: true },
  );

  /**
   * Escape selects the parent, which the menu has been claiming all along.
   *
   * `component-menu-actions.tsx` advertised `shortcut: "Esc"` on *Select parent*
   * while `core:component-exit` was bound to the bare letter **`a`** and nothing
   * rebound it — so the label was simply false. Binding it is the better half of
   * the fix: a modifier-less letter is a poor shortcut on a surface where typing
   * happens, and Escape is what every design tool uses to step out.
   *
   * GrapesJS' `a` binding is left in place — a second id means both work, and
   * `editor-user-flow.md` documents the pair.
   *
   * `force: 1` is mandatory here for the same reason the menu item needs it —
   * `CommandComponentExit.run` returns early unless the canvas has focus.
   */
  editor.Keymaps.add(
    "srg:select-parent",
    "escape",
    (ed) => ed.runCommand("core:component-exit", { force: 1 }),
    { prevent: true },
  );

  /**
   * The drag gate: what a drag acts on, and whether it may start at all.
   *
   * Both halves rewrite the options object `CommandAbstract.callRun` is about to
   * hand to `run` — it passes the *same* reference and honours `options.abort` —
   * so nothing here writes to a component. No model events, no undo entries,
   * nothing serialised. `delegate.move` was the alternative and would have needed
   * a per-component write to express the same thing.
   *
   * **1. A drag inside a block moves the block.** Dragging a line of text in the
   * cover block used to do nothing at all: `LOCK_PROPS` sets `draggable: false`
   * and `tlb-move` refuses outright. Promoting the target to the group boundary
   * turns that silent refusal into the thing the gesture obviously meant — in
   * Designer mode the block moves freely, in flow mode it reorders like any other
   * component. Reaching a *child* still needs the padlock or a drill, which is
   * ADR 0020's line and is not moved by this.
   *
   * **2. A drag only ever moves what is already selected.** `ComponentView`
   * stamps `draggable="true"` on every element and binds `dragstart`, while
   * selection happens on `click` — which fires *after* `dragstart`. So a drag
   * could begin on an element the user had never selected and, before ADR 0028
   * removed the toolbar, could not even see a handle for. Aborting that
   * gesture costs nothing — `handleDragStart` has already `preventDefault`ed the
   * native drag — and it is the reason a slipped pointer can no longer rearrange
   * somebody's invitation. Moving something is two deliberate gestures: select it,
   * then drag. See the note on the abort below for why the gate does *not* select
   * on your behalf.
   *
   * ⚠️ **This must run before `plugins/FreePosition`'s hook on the same event**,
   * which decides free-versus-flow from the final target. Registration order is what
   * guarantees it, and the order is not arbitrary: `PluginGeneral` sits in
   * `DEFAULT_EDITOR_PLUGINS` while `PluginFreePosition` is appended per-resource in
   * `editor-config.tsx`, after it.
   *
   * There is no unit assertion on that ordering, and it is worth knowing why: the
   * combined result is only observable once views exist, because FreePosition's half
   * reads computed style. `general.test.ts` pins this listener's own behaviour and
   * puts a canary on the `callRun` contract both halves depend on; the composition —
   * dragging inside a locked block in Designer mode — is covered by
   * `selection-handle.e2e.spec.ts`.
   */
  editor.on(
    "command:run:before:tlb-move",
    ({ options }: { options: Record<string, unknown> }) => {
      const raw = options.target;
      const targets = (
        Array.isArray(raw) ? raw : raw ? [raw] : editor.getSelectedAll()
      ) as Component[];
      const target = targets[targets.length - 1];
      if (!target) return;

      const boundary = closestGroupBoundary(target);
      const promoted = boundary && boundary !== target ? boundary : target;
      if (promoted !== target) options.target = promoted;

      const event = options.event as { type?: string } | undefined;
      if (
        event?.type === "dragstart" &&
        !editor.getSelectedAll().includes(promoted)
      ) {
        /**
         * Abort, and **do not** touch the selection.
         *
         * Selecting the target here was tried and is worse than doing nothing. A
         * drag ends with a `click` whose target is the common ancestor of the
         * mousedown and the mouseup — plain DOM semantics — so a drag that leaves
         * the element hands GrapesJS' click-select an ancestor, and it overwrote the
         * explicit selection a moment later. Measured: the wrapper ended up
         * selected. Fighting that would mean suppressing a click the browser is
         * right to send.
         *
         * So the guarantee this makes is the one that matters and the one it can
         * keep: **an unmeant drag moves nothing.** Where the selection lands
         * afterwards is ordinary click behaviour, unchanged by this gate.
         */
        options.abort = true;
      }
    },
  );

  /**
   * ⚠️ **No toolbar buttons.** Both commands used to be appended to
   * `component.get("toolbar")` on selection; the floating toolbar is gone
   * (`showToolbar: false` — ADR 0028) and they are now offered by the canvas
   * indicator, the canvas right-click menu and the Layers row, all through
   * `components/ComponentMenu/component-menu-actions.tsx`.
   *
   * The commands themselves are unchanged and still reachable by id, which is
   * what those three surfaces run. Keeping the append as well would put four
   * copies of the same availability logic in the codebase, and two of them
   * (`plugins/Box`, `plugins/FreePosition`) also *unset*, so they churned model
   * events on every selection change.
   */
};
