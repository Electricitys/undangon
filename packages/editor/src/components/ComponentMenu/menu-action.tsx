import { FC, ReactNode } from "react";
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@repo/ui/components/ui/context-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@repo/ui/components/ui/dropdown-menu";

/**
 * One thing a menu can do, described rather than rendered.
 *
 * The same actions are offered from four surfaces now — a Layers row's
 * right-click, the canvas' right-click, the canvas indicator's `⋯`, and a
 * content field row's `⋯` — and Radix's context and dropdown menus are
 * **different component trees**, so shared JSX is not available. A descriptor
 * plus one renderer per primitive set is how this repo already avoided writing
 * the list twice (`plugins/ContentFields/field-menu.tsx`); this generalises that
 * to every surface, so the answer to "what can I do to this component" has one
 * home.
 *
 * `null` and `false` are permitted members so a caller can `&&` an action in or
 * out without building the array conditionally.
 */
export type MenuAction = {
  /**
   * Stable across surfaces, and never shown. Tests and e2e select on it, so an
   * item can be re-labelled without rewriting them.
   */
  key: string;
  label: string;
  icon: ReactNode;
  shortcut?: string;
  /**
   * Greyed rather than hidden. Component menus hide an impossible action
   * instead — see `componentActions` — so this is for the case where the
   * neighbouring row explains the refusal, as the field list's arrows do.
   */
  disabled?: boolean;
  destructive?: boolean;
  /** A separator is drawn *above* this action. */
  separated?: boolean;
  run: () => void;
};

export type MenuActionLike = MenuAction | null | false | undefined;

const isAction = (action: MenuActionLike): action is MenuAction => !!action;

/**
 * The three components a menu primitive set has to provide.
 *
 * Passing the primitives in, rather than writing the `.map()` once per menu
 * kind, is what keeps the surfaces from drifting: a new field on `MenuAction` is
 * handled in one place and every surface gets it.
 */
export type MenuPrimitives = {
  Item: typeof ContextMenuItem | typeof DropdownMenuItem;
  Separator: typeof ContextMenuSeparator | typeof DropdownMenuSeparator;
  Shortcut: typeof ContextMenuShortcut | typeof DropdownMenuShortcut;
};

export const CONTEXT_MENU_PRIMITIVES: MenuPrimitives = {
  Item: ContextMenuItem,
  Separator: ContextMenuSeparator,
  Shortcut: ContextMenuShortcut,
};

export const DROPDOWN_MENU_PRIMITIVES: MenuPrimitives = {
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Shortcut: DropdownMenuShortcut,
};

/**
 * Renders a descriptor list into whichever menu it is given.
 *
 * `onSelect` rather than `onClick`: both Radix menus close themselves on select,
 * and `onClick` alone misses keyboard activation.
 */
export const MenuActions: FC<{
  actions: MenuActionLike[];
  primitives: MenuPrimitives;
}> = ({ actions, primitives }) => {
  const { Item, Separator, Shortcut } = primitives;

  return (
    <>
      {actions.filter(isAction).map((action) => (
        <div key={action.key}>
          {action.separated && <Separator />}
          <Item
            data-action={action.key}
            disabled={action.disabled}
            variant={action.destructive ? "destructive" : "default"}
            onSelect={action.run}
          >
            {action.icon}
            <span>{action.label}</span>
            {action.shortcut && <Shortcut>{action.shortcut}</Shortcut>}
          </Item>
        </div>
      ))}
    </>
  );
};
