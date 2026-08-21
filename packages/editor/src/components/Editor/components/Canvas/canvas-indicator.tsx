"use client";

import { FC, useEffect, useRef, useState } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import type { Component, Editor } from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import {
  ChevronRightIcon,
  ComponentIcon,
  ImageIcon,
  Link2Icon,
  MoreHorizontalIcon,
  MousePointerSquareDashedIcon,
  SquareIcon,
  SquarePlayIcon,
  TypeIcon,
  VariableIcon,
} from "lucide-react";

import { isGroupBoundary } from "../../../../blocks/lock";
import {
  DROPDOWN_MENU_PRIMITIVES,
  MenuActions,
} from "../../../ComponentMenu/menu-action";
import { componentMenuActions } from "../../../ComponentMenu/component-menu-actions";
import {
  LAYER_NAME_MAX,
  renameLayer,
} from "../../../../plugins/Layers/layer-manager/rename";

/**
 * What is selected, and what can be done to it — in one place that never moves.
 *
 * ## Why it is docked rather than floating
 *
 * GrapesJS' own chrome is per-element: a name badge beside whatever you hover
 * and a toolbar above whatever you select. On a 375 px phone frame that toolbar
 * is wider than most of what it decorates, it covers the element above it, and
 * it lands somewhere new on every click.
 *
 * The obvious fix — composite chrome over the frame from measured rects, the way
 * Figma, Framer and Wix do — is the one [ADR 0022] and [ADR 0027] have both
 * already rejected, because it means per-node rect tracking and scroll
 * synchronisation. A bar in a **fixed slot above the frame** delivers the same
 * thing for the selected element and measures nothing at all: no rects, no
 * scroll listeners, nothing inside the frame (so nothing that can leak into a
 * saved thumbnail — `docs/RISKS.md {#affordance-in-thumbnails}`), and nothing
 * that can cover the design.
 *
 * The trade it makes is distance: the actions for an element at the bottom of a
 * long invitation are a bar away. That is acceptable **only because the canvas
 * right-click menu is the near surface**, carrying the same
 * `componentMenuActions`. Identity does not need to be near the element; actions
 * do, and they have somewhere closer to live.
 *
 * ## Why it never unmounts
 *
 * A bar that appears with the selection would reflow the canvas on every click —
 * the original complaint, in a different costume. Deselected it keeps its height
 * and says so.
 */
export const CanvasIndicator: FC = () => {
  const editor = useEditorMaybe();
  const [selected, setSelected] = useState<Component | null>(null);
  /** Bumped to re-read a name or a lock that changed without a re-selection. */
  const [, bump] = useState(0);

  useEffect(() => {
    if (!editor) return;

    const sync = () => setSelected(editor.getSelected() ?? null);
    const redraw = () => bump((n) => n + 1);

    sync();
    editor.on("component:selected component:deselected", sync);
    /**
     * The two things that change *about* a selection without changing it. The
     * padlock on a Layers row listens to the same `draggable` event and for the
     * same reason (`layer-manager/use-block-lock.ts`): a lock toggled from the
     * menu has to reach the button that toggled it.
     */
    editor.on(
      "component:update:custom-name component:update:draggable",
      redraw,
    );

    return () => {
      editor.off("component:selected component:deselected", sync);
      editor.off(
        "component:update:custom-name component:update:draggable",
        redraw,
      );
    };
  }, [editor]);

  return (
    <div className="flex h-11 shrink-0 items-center justify-center border-b bg-muted px-3 dark:bg-muted-foreground">
      <div
        className="flex h-8 w-full max-w-3xl items-center gap-1 rounded-md border bg-background px-1.5 shadow-sm"
        data-testid="canvas-indicator"
      >
        {editor && selected ? (
          <SelectionBar editor={editor} component={selected} />
        ) : (
          <span className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
            <MousePointerSquareDashedIcon className="size-3.5" />
            Nothing selected — click an element on the canvas
          </span>
        )}
      </div>
    </div>
  );
};

const SelectionBar: FC<{ editor: Editor; component: Component }> = ({
  editor,
  component,
}) => {
  const actions = componentMenuActions(editor, component, "canvas");

  return (
    <>
      <Breadcrumb editor={editor} component={component} />
      <ComponentName editor={editor} component={component} />

      {/*
        Anchored right, and the only part of the bar that is. The breadcrumb and
        the name both change width with the selection; if the buttons sat after
        them they would move on every click — reintroducing, in the one element
        that promised to hold still, exactly what this replaced.
      */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto shrink-0"
            title="Actions for this element"
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <MenuActions
            actions={actions}
            primitives={DROPDOWN_MENU_PRIMITIVES}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
};

/**
 * The ancestors, clickable.
 *
 * Read from `parents()` at render — no mode, no stack, no dimming layer and
 * nothing written — which is what separates it from the Illustrator-style
 * isolation `docs/features/block-locking.md` records as deliberately not built.
 *
 * It also answers a recorded gap: an embedded video cannot be clicked on the
 * canvas at all (`{#embed-not-clickable}`), and until now the only route to the
 * section holding it was the Layers tree.
 *
 * Truncated to the nearest few and given a fixed maximum width, because a chain
 * that grew with the selection would push the actions around.
 */
const Breadcrumb: FC<{ editor: Editor; component: Component }> = ({
  editor,
  component,
}) => {
  const ancestors = component
    .parents()
    .filter((parent) => parent.get("type") !== "wrapper" && !!parent.parent())
    .reverse()
    .slice(-3);

  if (!ancestors.length) return null;

  return (
    <div className="flex min-w-0 max-w-[45%] shrink items-center">
      {ancestors.map((ancestor) => (
        <button
          key={ancestor.getId()}
          type="button"
          onClick={() => editor.select(ancestor)}
          onMouseEnter={() =>
            editor.Layers.setLayerData(ancestor, { hovered: true })
          }
          onMouseLeave={() =>
            editor.Layers.setLayerData(ancestor, { hovered: false })
          }
          className="flex min-w-0 items-center gap-0.5 rounded px-1 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <span className="truncate">{ancestor.getName()}</span>
          <ChevronRightIcon className="size-3 shrink-0 opacity-50" />
        </button>
      ))}
    </div>
  );
};

/**
 * The name, editable in place.
 *
 * Through the same `renameLayer` the Layers row uses, so the rules hold here
 * too: typing the derived name back is a reset rather than an override, and
 * clearing `unset`s instead of writing an empty string into every saved project.
 */
const ComponentName: FC<{ editor: Editor; component: Component }> = ({
  editor,
  component,
}) => {
  const [renaming, setRenaming] = useState(false);
  const cancelled = useRef(false);
  const name = component.getName();

  const commit = (value: string) => {
    setRenaming(false);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    renameLayer(component, value);
  };

  if (renaming) {
    return (
      <Input
        autoFocus
        defaultValue={name}
        maxLength={LAYER_NAME_MAX}
        className="h-6 min-w-0 flex-1 px-1 py-0 text-xs"
        onFocus={(event) => event.currentTarget.select()}
        onBlur={(event) => commit(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            cancelled.current = true;
            event.currentTarget.blur();
          }
          // Backspace is bound to `core:component-delete`.
          event.stopPropagation();
        }}
      />
    );
  }

  return (
    <button
      type="button"
      onDoubleClick={() => {
        cancelled.current = false;
        setRenaming(true);
      }}
      title="Double-click to rename"
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-xs font-medium",
        "hover:bg-accent",
      )}
    >
      <ComponentTypeIcon editor={editor} component={component} />
      <span className="truncate">{name}</span>
    </button>
  );
};

/** The same vocabulary the Layers tree draws, so a row and the bar agree. */
const ComponentTypeIcon: FC<{ editor: Editor; component: Component }> = ({
  component,
}) => {
  if (isGroupBoundary(component))
    return <ComponentIcon className="size-3.5 shrink-0" />;

  switch (component.get("type")) {
    case "video":
    case "audio":
      return <SquarePlayIcon className="size-3.5 shrink-0" />;
    case "image":
      return <ImageIcon className="size-3.5 shrink-0" />;
    case "link":
      return <Link2Icon className="size-3.5 shrink-0" />;
    case "text":
      return <TypeIcon className="size-3.5 shrink-0" />;
    case "variable":
      return <VariableIcon className="size-3.5 shrink-0" />;
    default:
      return <SquareIcon className="size-3.5 shrink-0" />;
  }
};
