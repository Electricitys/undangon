import * as React from "react";
import { FC, PropsWithChildren } from "react";
import type { Component, Editor } from "grapesjs";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@repo/ui/components/ui/context-menu";
import {
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  GroupIcon,
  LockIcon,
  LockOpenIcon,
  PackagePlusIcon,
  PencilIcon,
  ScanIcon,
  TrashIcon,
} from "lucide-react";

import { isSubtreeLocked, setSubtreeLocked } from "../../../blocks/lock";
import { SAVE_AS_BLOCK_COMMAND } from "../../General/grapesjs-plugin";
import { WRAP_IN_BOX_COMMAND } from "../../Box/grapesjs-plugin";
import { setDrilled, toggleDrilled } from "../drill";
import { layerActions, lockTargetOf } from "./layer-actions";

type LayerMenuProps = PropsWithChildren<{
  editor: Editor;
  component: Component;
  /** Row state the menu labels itself from, already computed by the row. */
  visible: boolean;
  drilled: boolean;
  locked: boolean;
  onRename: () => void;
  onToggleVisibility: () => void;
  /** Opens the row, so *Look inside* shows what it just revealed. */
  onDrilled: () => void;
}>;

/**
 * Right-click on a layer row.
 *
 * Every item here already existed as a gesture — a toolbar button on the canvas,
 * an icon that appears on hover, a double-click, a keystroke. That is the point:
 * this is a **discovery surface**, not a second implementation. Each item runs
 * the same command or the same helper the original affordance runs, so there is
 * no path through this menu that can do something the rest of the editor cannot
 * undo, serialize or refuse.
 *
 * Three rules it follows:
 *
 * 1. **Opening selects the row.** Not decoration: `tlb-clone` and `core:copy`
 *    act on *the selection*, so a menu that acted on a component without
 *    selecting it would duplicate whatever happened to be selected before.
 *    Selecting first also makes the canvas agree with the menu about what is
 *    about to change, which is what stops a mis-click being a surprise.
 * 2. **An item that cannot work is not shown.** `layerActions` reads the same
 *    `removable`/`copyable` flags GrapesJS' own toolbar consults, so a repeat's
 *    template item offers no *Delete* ([ADR 0014]) and a locked block's
 *    internals offer no *Duplicate* — rather than offering an action that logs a
 *    warning and does nothing.
 * 3. **The lock resolves upward**, exactly as `core:toggle-block-lock` does, so
 *    right-clicking the heading you just found you could not move offers the key
 *    to the block that is holding it.
 */
export const LayerContextMenu: FC<LayerMenuProps> = ({
  children,
  ...props
}) => (
  <ContextMenu
    onOpenChange={(open) => {
      // Selecting on open, not on pick: see rule 1 above.
      if (open) props.editor.select(props.component);
    }}
  >
    {/*
      `display: contents` rather than `asChild` on the row itself. The trigger
      contributes `data-slot="context-menu-trigger"`, and `Item` spreads incoming
      props *after* its own `data-slot="item"` — so triggering on the row would
      quietly rename its slot and take it out of range of any `[data-slot=item]`
      selector written later. A contents box adds no layout of its own and still
      receives the bubbled right-click.
    */}
    <ContextMenuTrigger asChild>
      <div className="contents">{children}</div>
    </ContextMenuTrigger>
    <ContextMenuContent className="w-56">
      {/*
        The items are their own component because Radix mounts the content only
        while the menu is open — which is exactly when `layerActions` should be
        asked. Computed in the wrapper it would answer from whenever the row last
        rendered, and it would run `Components.canMove` once per row per render:
        forty needless tree checks to draw a panel nobody has right-clicked.
      */}
      <LayerMenuItems {...props} />
    </ContextMenuContent>
  </ContextMenu>
);

const LayerMenuItems: FC<Omit<LayerMenuProps, "children">> = ({
  editor,
  component,
  visible,
  drilled,
  locked,
  onRename,
  onToggleVisibility,
  onDrilled,
}) => {
  const actions = layerActions(editor, component);
  const lockTarget = lockTargetOf(component);

  const drill = () => {
    if (toggleDrilled(editor, component)) onDrilled();
  };

  const toggleLock = () => {
    if (!lockTarget) return;
    setSubtreeLocked(lockTarget, !isSubtreeLocked(lockTarget));
    // Same promotion the padlock performs: a drill is a lens and an unlock is a
    // decision, so a row must never look like both at once.
    if (drilled) setDrilled(editor, component, false);
  };

  const run = (command: string) => {
    editor.select(component);
    editor.runCommand(command, { component });
  };

  return (
    <>
      <ContextMenuItem onSelect={onRename}>
        <PencilIcon />
        Rename
        <ContextMenuShortcut>F2</ContextMenuShortcut>
      </ContextMenuItem>

      {(actions.canDrill || lockTarget) && <ContextMenuSeparator />}

      {actions.canDrill && (
        <ContextMenuItem onSelect={drill}>
          <ScanIcon />
          {drilled ? "Stop looking inside" : "Look inside"}
          <ContextMenuShortcut>Dbl-click</ContextMenuShortcut>
        </ContextMenuItem>
      )}
      {lockTarget && (
        <ContextMenuItem onSelect={toggleLock}>
          {locked ? <LockOpenIcon /> : <LockIcon />}
          {locked ? "Unlock structure" : "Lock structure"}
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      {actions.canWrap && (
        <ContextMenuItem onSelect={() => run(WRAP_IN_BOX_COMMAND)}>
          <GroupIcon />
          Wrap in box
        </ContextMenuItem>
      )}
      {actions.canDuplicate && (
        <ContextMenuItem
          onSelect={() => {
            // `tlb-clone` is `core:copy` + `core:paste`, both of which read the
            // selection — hence the select, and hence no `{ component }`.
            editor.select(component);
            editor.runCommand("tlb-clone");
          }}
        >
          <CopyIcon />
          Duplicate
        </ContextMenuItem>
      )}
      {actions.canSaveAsBlock && (
        <ContextMenuItem onSelect={() => run(SAVE_AS_BLOCK_COMMAND)}>
          <PackagePlusIcon />
          Save as block…
        </ContextMenuItem>
      )}

      <ContextMenuSeparator />

      <ContextMenuItem onSelect={onToggleVisibility}>
        {visible ? <EyeOffIcon /> : <EyeIcon />}
        {visible ? "Hide" : "Show"}
      </ContextMenuItem>

      {actions.canDelete && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="destructive"
            onSelect={() => run("core:component-delete")}
          >
            <TrashIcon />
            Delete
            <ContextMenuShortcut>⌫</ContextMenuShortcut>
          </ContextMenuItem>
        </>
      )}
    </>
  );
};
