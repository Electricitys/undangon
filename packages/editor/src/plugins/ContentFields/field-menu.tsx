import { FC, PropsWithChildren, ReactNode } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@repo/ui/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Button } from "@repo/ui/components/ui/button";
import { MoreHorizontalIcon } from "lucide-react";

/**
 * One thing a designer can do to a field row.
 *
 * A **description** rather than JSX, because the same four actions are offered
 * twice — from the row's `⋯` button and from a right-click — and Radix's dropdown
 * and context menus are different component trees, so shared JSX is not an
 * option. Two hand-written copies of the list is exactly the drift this repo
 * keeps warning about: the one that gets a new item, and the one that quietly
 * does not.
 *
 * `null` is a permitted member so a caller can `&&` an action in or out without
 * building the array conditionally.
 */
export type RowAction = {
  label: string;
  icon: ReactNode;
  /** Shown greyed rather than hidden: the row above or below explains why. */
  disabled?: boolean;
  destructive?: boolean;
  /** A separator is drawn *above* this action. */
  separated?: boolean;
  run: () => void;
};

const isAction = (action: RowAction | null | false): action is RowAction =>
  !!action;

/** The `⋯` button — the discoverable half. */
export const RowActionsMenu: FC<{
  actions: (RowAction | null | false)[];
  label?: string;
}> = ({ actions, label = "Field actions" }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon-sm" title={label}>
        <MoreHorizontalIcon className="size-5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent>
      {actions.filter(isAction).map((action) => (
        <div key={action.label}>
          {action.separated && <DropdownMenuSeparator />}
          <DropdownMenuItem
            disabled={action.disabled}
            variant={action.destructive ? "destructive" : "default"}
            onClick={action.run}
          >
            {action.icon}
            <span>{action.label}</span>
          </DropdownMenuItem>
        </div>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Right-click anywhere on the row — the fast half, same list. */
export const RowContextMenu: FC<
  PropsWithChildren<{ actions: (RowAction | null | false)[] }>
> = ({ actions, children }) => (
  <ContextMenu>
    <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
    <ContextMenuContent className="w-48">
      {actions.filter(isAction).map((action) => (
        <div key={action.label}>
          {action.separated && <ContextMenuSeparator />}
          <ContextMenuItem
            disabled={action.disabled}
            variant={action.destructive ? "destructive" : "default"}
            onSelect={action.run}
          >
            {action.icon}
            <span>{action.label}</span>
          </ContextMenuItem>
        </div>
      ))}
    </ContextMenuContent>
  </ContextMenu>
);
