import { FC, PropsWithChildren } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@repo/ui/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Button } from "@repo/ui/components/ui/button";
import { MoreHorizontalIcon } from "lucide-react";

import {
  CONTEXT_MENU_PRIMITIVES,
  DROPDOWN_MENU_PRIMITIVES,
  MenuActions,
  type MenuActionLike,
} from "../../components/ComponentMenu/menu-action";

/**
 * A field row's actions, offered twice: from the row's `⋯` button and from a
 * right-click.
 *
 * The list itself is built by the caller and passed in — see `field-list.tsx`.
 * Both the descriptor and the two renderers now live in
 * `components/ComponentMenu/menu-action.tsx`, shared with the Layers row, the
 * canvas menu and the canvas indicator, so a field row and a component row
 * cannot drift into behaving differently.
 *
 * Field rows are the one surface that **greys out** an impossible action rather
 * than hiding it: "Move up" on the first field is disabled because the row above
 * it is the explanation. A component menu hides instead, because nothing on
 * screen would say why the item was there.
 */
export type RowAction = MenuActionLike;

/** The `⋯` button — the discoverable half. */
export const RowActionsMenu: FC<{
  actions: RowAction[];
  label?: string;
}> = ({ actions, label = "Field actions" }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon-sm" title={label}>
        <MoreHorizontalIcon className="size-5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      <MenuActions actions={actions} primitives={DROPDOWN_MENU_PRIMITIVES} />
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Right-click anywhere on the row — the fast half, same list. */
export const RowContextMenu: FC<PropsWithChildren<{ actions: RowAction[] }>> = ({
  actions,
  children,
}) => (
  <ContextMenu>
    <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
    <ContextMenuContent className="w-48">
      <MenuActions actions={actions} primitives={CONTEXT_MENU_PRIMITIVES} />
    </ContextMenuContent>
  </ContextMenu>
);
