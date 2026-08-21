import type { Component, Editor } from "grapesjs";
import {
  ArrowUpLeftIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  GroupIcon,
  LinkIcon,
  LockIcon,
  LockOpenIcon,
  MoveIcon,
  PackagePlusIcon,
  TrashIcon,
} from "lucide-react";

import { isSubtreeLocked, setSubtreeLocked } from "../../blocks/lock";
import { SAVE_AS_BLOCK_COMMAND, DUPLICATE_COMMAND, DUPLICATE_SHORTCUT } from "../../plugins/General";
import { WRAP_IN_BOX_COMMAND } from "../../plugins/Box/grapesjs-plugin";
import { WRAP_IN_LINK_COMMAND } from "../../plugins/Link/grapesjs-plugin";
import { setDrilled } from "../../plugins/Layers/drill";
import {
  canFreePositionNow,
  designerModeIsOn,
  isFreePositioned,
} from "../../plugins/FreePosition/free-position-gate";
import { FREE_POSITION_ELEMENT_COMMAND } from "../../plugins/FreePosition/grapesjs-plugin";
import { componentActions, lockTargetOf } from "./component-actions";
import type { MenuAction, MenuActionLike } from "./menu-action";

/** Which menu is asking. The list is the same; three items are not. */
export type MenuSurface = "canvas" | "layers";

/**
 * Everything a component can be told to do, in one list.
 *
 * Written once and rendered by the Layers row's right-click, the canvas'
 * right-click and the canvas indicator's overflow, so those three cannot drift.
 * Two rules carry over from the Layers menu that introduced them, and both are
 * load-bearing:
 *
 * 1. **An item that cannot work is not shown.** Everything here is gated by
 *    {@link componentActions}, which reads the same `removable`/`copyable`/
 *    `draggable` flags GrapesJS' own toolbar consults — so a repeat's template
 *    item is never offered *Delete* (ADR 0014) and a locked block's internals
 *    are never offered *Duplicate*.
 * 2. **The lock resolves upward.** Right-clicking the heading you have just
 *    found you cannot move offers the key to the block holding it, exactly as
 *    `core:toggle-block-lock` does.
 *
 * The caller selects the component *before* rendering this: `tlb-clone` is
 * `core:copy` + `core:paste` and both read the selection, not the argument.
 */
export const componentMenuActions = (
  editor: Editor,
  component: Component,
  surface: MenuSurface,
): MenuActionLike[] => {
  const actions = componentActions(editor, component);
  const lockTarget = lockTargetOf(component);
  const locked = lockTarget ? isSubtreeLocked(lockTarget) : false;
  const visible = editor.Layers.getLayerData(component).visible;

  const run = (command: string) => () => {
    editor.select(component);
    editor.runCommand(command, { component });
  };

  return [
    /**
     * Canvas only, and only when there is somewhere to go.
     *
     * In the Layers tree the parent is the row above — already on screen, already
     * clickable. On the canvas a parent can be impossible to reach: a cross-origin
     * embed swallows its own clicks (`docs/RISKS.md {#embed-not-clickable}`) and a
     * container with no padding has no surface of its own to hit.
     *
     * `force: 1` is **mandatory**. `CommandComponentExit.run` begins
     * `if (!ed.Canvas.hasFocus() && !opts.force) return`, and the canvas does not
     * have focus while a menu in the top document does — so without it this item
     * silently does nothing, which is the failure mode the whole "an item that
     * cannot work is not shown" rule exists to avoid.
     */
    surface === "canvas" &&
      canSelectParent(component) && {
        key: "select-parent",
        label: "Select parent",
        icon: <ArrowUpLeftIcon />,
        shortcut: "Esc",
        run: () => editor.runCommand("core:component-exit", { force: 1 }),
      },

    lockTarget && {
      key: "toggle-lock",
      label: locked ? "Unlock structure" : "Lock structure",
      icon: locked ? <LockOpenIcon /> : <LockIcon />,
      separated: true,
      run: () => {
        setSubtreeLocked(lockTarget, !locked);
        /**
         * A real unlock **promotes** a drill and drops it. The two must never be
         * true at once: a drill is a view lens that ends when you leave the
         * block, an unlock is an authoring decision that persists and travels
         * with a block sold on the marketplace (ADR 0020). Idempotent when there
         * is no drill, which is why it needs no surface branch — unlocking from
         * the canvas has to settle the panel's lens too.
         */
        setDrilled(editor, lockTarget, false);
      },
    },

    /**
     * Designer mode only, and only where it would do something.
     *
     * `canFreePositionNow` is the plugin's own verdict, read through
     * `free-position-gate` rather than re-derived — so the six refusals ADR 0027
     * lists (the wrapper, a fixed element, the fluid viewport, inside a repeat,
     * a locked block, the loading screen) refuse here identically. Already-free
     * elements are skipped too: freeing them again is a no-op.
     */
    designerModeIsOn(editor) &&
      !isFreePositioned(component) &&
      canFreePositionNow(editor, component) && {
        key: "free-position",
        label: "Free position",
        icon: <MoveIcon />,
        separated: true,
        run: run(FREE_POSITION_ELEMENT_COMMAND),
      },

    actions.canWrap && {
      key: "wrap-in-box",
      label: "Wrap in box",
      icon: <GroupIcon />,
      separated: true,
      run: run(WRAP_IN_BOX_COMMAND),
    },
    /**
     * The other half of *Wrap in box*, and grouped with it on purpose: both take
     * a component and give it a parent it did not have. This one is what makes
     * "any DOM can have a link" true — the anchor is the wrapper, and the `href`
     * on it is bindable, so a button, an image or a whole card becomes tappable
     * without every block type growing a link trait of its own.
     *
     * The label follows `actions.linkConverts`, because the command does two
     * different things (see {@link ComponentActionSet.linkConverts}).
     */
    actions.canLink && {
      key: "wrap-in-link",
      label: actions.linkConverts ? "Turn into link" : "Wrap in link",
      icon: <LinkIcon />,
      run: run(WRAP_IN_LINK_COMMAND),
    },
    actions.canDuplicate && {
      key: "duplicate",
      label: "Duplicate",
      icon: <CopyIcon />,
      shortcut: DUPLICATE_SHORTCUT,
      // The command, not `tlb-clone` directly, so the menu and the ⌘D keymap run
      // one implementation and re-check one availability rule. It selects and
      // clones internally.
      run: run(DUPLICATE_COMMAND),
    },
    actions.canSaveAsBlock && {
      key: "save-as-block",
      label: "Save as block…",
      icon: <PackagePlusIcon />,
      run: run(SAVE_AS_BLOCK_COMMAND),
    },

    /**
     * On the canvas this is one-way. Hiding writes `display: none` — a real,
     * undoable, *published* edit (`docs/RISKS.md {#layers-visibility-publishes}`)
     * — and a hidden component cannot be right-clicked, so "Show" is unreachable
     * there. Offering a toggle whose other half you can never reach would be a
     * label that lies; the Layers row, where a hidden row is still a row, keeps
     * both.
     */
    actions.canHide &&
      (surface === "layers" || visible) && {
        key: "toggle-visibility",
        label: visible ? "Hide" : "Show",
        icon: visible ? <EyeOffIcon /> : <EyeIcon />,
        separated: true,
        run: () => editor.Layers.setLayerData(component, { visible: !visible }),
      },

    actions.canDelete && {
      key: "delete",
      label: "Delete",
      icon: <TrashIcon />,
      shortcut: "⌫",
      separated: true,
      destructive: true,
      run: run("core:component-delete"),
    },
  ];
};

/**
 * Whether *Select parent* would land somewhere worth being.
 *
 * The wrapper is excluded: it is the page, it answers `false` to every other
 * action in the menu, and "select the page" is not what anyone means by "select
 * the parent". `selectable` is honoured because `editor.select` would skip such
 * a parent anyway, and an item that visibly selects something else is worse than
 * no item.
 */
const canSelectParent = (component: Component): boolean => {
  const parent = component.parent();
  if (!parent || parent.get("type") === "wrapper" || !parent.parent()) {
    return false;
  }
  return parent.get("selectable") !== false;
};

/** Narrowed for callers that render the list directly. */
export type ComponentMenuAction = MenuAction;
