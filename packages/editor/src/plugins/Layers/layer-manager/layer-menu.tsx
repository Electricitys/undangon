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
import { PencilIcon, ScanIcon } from "lucide-react";

import {
  CONTEXT_MENU_PRIMITIVES,
  MenuActions,
} from "../../../components/ComponentMenu/menu-action";
import { componentActions } from "../../../components/ComponentMenu/component-actions";
import { componentMenuActions } from "../../../components/ComponentMenu/component-menu-actions";
import { toggleDrilled } from "../drill";

type LayerMenuProps = PropsWithChildren<{
  editor: Editor;
  component: Component;
  /** Row state the drill item labels itself from, already computed by the row. */
  drilled: boolean;
  onRename: () => void;
  /** Opens the row, so *Look inside* shows what it just revealed. */
  onDrilled: () => void;
}>;

/**
 * Right-click on a layer row.
 *
 * Most of what it offers is `componentMenuActions` — the list the canvas'
 * right-click and the canvas indicator render too, so the three cannot drift and
 * the "an item that cannot work is not shown" rule keeps one home. Two items are
 * genuinely this row's own and are prepended here:
 *
 * - **Rename**, which needs the row's inline `Input`; there is no canvas
 *   equivalent, so the canvas menu does not offer it.
 * - **Look inside**, the drill. ADR 0020 makes it a *panel* lens that gates
 *   panel dragging, so on the canvas it would change nothing visible.
 *
 * Opening selects the row. Not decoration: `Duplicate` is `core:copy` +
 * `core:paste`, both of which act on the selection, so a menu that acted without
 * selecting would duplicate whatever happened to be selected before.
 */
export const LayerContextMenu: FC<LayerMenuProps> = ({ children, ...props }) => (
  <ContextMenu
    onOpenChange={(open) => {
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
        while the menu is open — which is exactly when availability should be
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
  drilled,
  onRename,
  onDrilled,
}) => {
  const { canDrill } = componentActions(editor, component);

  const drill = () => {
    if (toggleDrilled(editor, component)) onDrilled();
  };

  return (
    <>
      <ContextMenuItem onSelect={onRename}>
        <PencilIcon />
        <span>Rename</span>
        <ContextMenuShortcut>F2</ContextMenuShortcut>
      </ContextMenuItem>

      {canDrill && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={drill}>
            <ScanIcon />
            <span>{drilled ? "Stop looking inside" : "Look inside"}</span>
            <ContextMenuShortcut>Dbl-click</ContextMenuShortcut>
          </ContextMenuItem>
        </>
      )}

      <MenuActions
        actions={componentMenuActions(editor, component, "layers")}
        primitives={CONTEXT_MENU_PRIMITIVES}
      />
    </>
  );
};
