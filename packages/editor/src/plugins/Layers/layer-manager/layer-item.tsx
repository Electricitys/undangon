import * as React from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import { MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  groupChildren,
  isGroupBoundary,
  isSubtreeLocked,
  setSubtreeLocked,
} from "../../../blocks/lock";
import { setDrilled, setRevealed, toggleDrilled } from "../drill";
import { useDrillState } from "./use-drill-state";
import { useBlockLock } from "./use-block-lock";
import { LAYER_NAME_MAX, renameLayer } from "./rename";
import { LayerContextMenu } from "./layer-menu";
import { keymapTransparent } from "../../General/hotkeys";
import {
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "@repo/ui/components/ui/item";
import {
  ChevronDownIcon,
  ComponentIcon,
  EyeIcon,
  EyeOffIcon,
  ImageIcon,
  Link2Icon,
  LockIcon,
  LockOpenIcon,
  PencilIcon,
  SquareIcon,
  SquarePlayIcon,
  TypeIcon,
  VariableIcon,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
} from "@repo/ui/components/ui/collapsible";
import { Input } from "@repo/ui/components/ui/input";

export declare interface LayerItemProps extends React.HTMLProps<HTMLDivElement> {
  component: Component;
  level: number;
  draggingCmp?: Component;
  dragParent?: Component;
  /** True for every row rendered beneath a revealed block. Purely cosmetic. */
  insideBlock?: boolean;
}

const itemStyle = { maxWidth: `100%` };

export default function LayerItem({
  component,
  draggingCmp,
  dragParent,
  ...props
}: LayerItemProps) {
  const editor = useEditor();
  const { Layers } = editor;
  const layerRef = useRef<HTMLDivElement>(null);
  const [layerData, setLayerData] = useState(Layers.getLayerData(component));
  const [renaming, setRenaming] = useState(false);
  /**
   * Escape has to beat the blur that follows it. Blur is the commit — that is
   * what makes clicking away elsewhere in the panel save rather than silently
   * discard — so cancelling means marking the pending blur as void, not racing
   * to restore the input's value before it fires.
   */
  const renameCancelled = useRef(false);
  const {
    open,
    selected,
    hovered,
    components: layerComponents,
    visible,
    name,
  } = layerData;

  const isBlock = isGroupBoundary(component);
  const { revealed, drilled } = useDrillState(editor, component);
  const locked = useBlockLock(editor, component, isBlock);

  /**
   * A block shows as **one row**, not as the forty nodes it is made of.
   *
   * `groupChildren` passes an ordinary component's children straight through —
   * so GrapesJS's own `layerable` filtering and `delegate.layer` redirection are
   * preserved — and for a group boundary returns only the nearest nested
   * boundaries, skipping the wrapper divs in between. The gift block therefore
   * reads as "Kado Digital → Rekening, Rekening" rather than fifteen rows.
   *
   * Done here rather than with `layerable: false` on the block's internals
   * because `LayerManager.getComponents` filters on that flag *without recursing
   * past a rejected node* — hiding the wrappers would take the account cards
   * inside them out of the tree too. This is a pure read; nothing is written, so
   * it cannot reach the undo stack or the saved project.
   */
  const summaryChildren = useMemo(
    () => groupChildren(component, layerComponents),
    [component, layerComponents],
  );

  /**
   * …and the second tier: a **revealed** block shows what it is actually made of.
   *
   * The summary is right for finding a section and useless for understanding one.
   * The Cover block has no nested blocks at all, so its summary is empty and its
   * row was a permanent leaf — eleven named components with no way in. Revealing
   * swaps in GrapesJS's own child list, and the recursion then needs no special
   * case: those children are not boundaries, so `groupChildren` passes *their*
   * children through, and a nested block below still reads as one summary row
   * until it is revealed in its own right.
   */
  const components = useMemo(
    () => (isBlock && revealed ? layerComponents : summaryChildren),
    [isBlock, revealed, layerComponents, summaryChildren],
  );

  const componentsIds = components.map((cmp) => cmp.getId());
  const isDragging = draggingCmp === component;
  const cmpHash = componentsIds.join("-");
  const level = props.level + 1;
  const isHovered = hovered || dragParent === component;
  const componentType = component.getType() || "default";
  /** Cosmetic only — the tint that says "you are looking inside a block". */
  const childrenInsideBlock = isBlock || !!props.insideBlock;

  useEffect(() => {
    if (level === 0) setLayerData(Layers.getLayerData(component));
    if (layerRef.current) {
      (layerRef.current as any).__cmp = component;
    }
  }, [component]);

  useEffect(() => {
    const up = (cmp: Component) => {
      if (cmp === component) setLayerData(Layers.getLayerData(cmp));
    };
    const ev = Layers.events.component;
    editor.on(ev, up);

    return () => {
      editor.off(ev, up);
    };
  }, [editor, Layers, component]);

  /**
   * Follow the canvas. Selecting a node three blocks deep is worth nothing if its
   * row is nine hundred pixels below the fold. `nearest` rather than `center`
   * because there are two nested scroll containers here — the panel's `ScrollArea`
   * viewport and this tree's own `overflow-y-auto` — and `nearest` is the only
   * option that leaves an already-visible row where it is.
   */
  useEffect(() => {
    if (selected) layerRef.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const cmpToRender = useMemo(() => {
    return components.map((cmp) => (
      <LayerItem
        key={cmp.getId()}
        component={cmp}
        level={level}
        draggingCmp={draggingCmp}
        dragParent={dragParent}
        insideBlock={childrenInsideBlock}
      />
    ));
  }, [cmpHash, level, childrenInsideBlock, draggingCmp, dragParent]);

  const toggleOpen = () => {
    Layers.setLayerData(component, { open: !open });
  };

  const toggleVisibility = () => {
    Layers.setLayerData(component, { visible: !visible });
  };

  const select = (event: MouseEvent) => {
    Layers.setLayerData(component, { selected: true }, { event });
  };

  const hover = (value: boolean) => {
    Layers.setLayerData(component, { hovered: value });
  };

  const hasChildren = components.length > 0;
  /**
   * A block with no nested blocks still has internals worth opening, so its
   * chevron is live even though its summary is empty. Everything else can only be
   * opened when it has rows to show.
   */
  const canExpand = hasChildren || (isBlock && layerComponents.length > 0);

  const expand = () => {
    if (!visible || !canExpand) return;
    // Nothing to show but the internals — reveal and open in the one click.
    if (isBlock && !revealed && !summaryChildren.length) {
      setRevealed(editor, component, true);
    }
    toggleOpen();
  };

  /**
   * Rename — the one thing the Layers panel could not do, and the reason a tree
   * of forty rows reading "Div, Div, Div" was so hard to navigate.
   *
   * The box opens **prefilled with the name shown on the row**, derived or not;
   * {@link renameLayer} is what makes that safe (typing the derived name back is
   * a reset, not an override). Commit on Enter or on blur, cancel on Escape.
   */
  const startRename = () => {
    renameCancelled.current = false;
    setRenaming(true);
  };

  const commitRename = (value: string) => {
    setRenaming(false);
    if (renameCancelled.current) {
      renameCancelled.current = false;
      return;
    }
    if (renameLayer(component, value)) {
      // `layer:component` fires for `custom-name` and the subscription above
      // would catch it; re-read anyway so the row never depends on GrapesJS
      // re-emitting for an `unset` in order to show the cleared name.
      setLayerData(Layers.getLayerData(component));
    }
  };

  /**
   * Drill in: reveal the internals *and* let them be re-ordered from the panel.
   *
   * Double-click is the whole gate. A customer clicking about on the canvas
   * reveals blocks (see `revealAncestors`) but never drills into one, so the lock
   * that stops them dragging a line out of a block survives their entire session.
   * GrapesJS's auto-open skips selections that came `fromLayers`, so the row will
   * not open itself and this has to.
   */
  const drill = () => {
    if (!isBlock || !layerComponents.length) return;
    if (toggleDrilled(editor, component)) {
      Layers.setLayerData(component, { open: true });
    }
  };

  /**
   * Double-click means *the obvious thing for this row*, and the two rows differ.
   *
   * On a block it drills, and that is not negotiable: ADR 0020 makes the drill
   * "a gesture nobody performs by accident" the whole reason a customer's session
   * cannot unlock a block, and moving it to a click or a single keystroke would
   * give that away. On everything else — the divs and headings a designer
   * actually needs to tell apart — nothing was bound to it, and renaming is what
   * a double-click means in every layers panel anyone has used.
   *
   * A block is renamed from the context menu or with F2 instead, which is why
   * both exist.
   */
  const doubleClick = () => {
    if (isBlock && layerComponents.length) return drill();
    startRename();
  };

  /**
   * F2 anywhere, Enter on the row you just clicked.
   *
   * The row is focusable (`tabIndex`) for this, which also makes the tree
   * keyboard-reachable for the first time. Scoped to the row rather than
   * registered as a GrapesJS keymap on purpose: a global Enter would fire while
   * the designer is typing in the Style manager, and a global F2 would fire with
   * the canvas focused and rename whatever the panel happened to be showing.
   */
  const keyDown = (event: React.KeyboardEvent) => {
    if (renaming) return;
    if (event.key !== "F2" && event.key !== "Enter") return;
    event.preventDefault();
    event.stopPropagation();
    startRename();
  };

  /**
   * The padlock: the same escape hatch as the canvas toolbar's
   * `core:toggle-block-lock`, on the row where you just discovered you needed it.
   *
   * Clicking it while merely drilled **promotes** the drill to a real unlock. The
   * two are not the same thing and must not be confused: a drill is a view lens
   * that ends when you leave the block, while an unlock is an authoring decision
   * that persists, is undoable, and travels with a block sold on the marketplace.
   * Promoting drops the drill bit so the row can only be in one of the two states.
   */
  const toggleLock = () => {
    setSubtreeLocked(component, !isSubtreeLocked(component));
    if (drilled) setDrilled(editor, component, false);
  };

  const Icon = () => {
    // A block is not a div, and until now it drew the same square as one.
    if (isBlock) return <ComponentIcon size={14} />;
    switch (componentType) {
      case "video":
      case "audio":
        return <SquarePlayIcon size={14} />;
      case "image":
        return <ImageIcon size={14} />;
      case "link":
        return <Link2Icon size={14} />;
      case "text":
        return <TypeIcon size={14} />;
      case "variable":
        return <VariableIcon size={14} />;
      default:
        return <SquareIcon size={14} />;
    }
  };

  return (
    <Collapsible open={open}>
      <LayerContextMenu
        editor={editor}
        component={component}
        drilled={drilled}
        onRename={startRename}
        onDrilled={() => Layers.setLayerData(component, { open: true })}
      >
        <Item
          data-active={selected}
          data-visible={visible}
          data-dragging={isDragging}
          data-hover={isHovered}
          data-inside-block={!!props.insideBlock}
          data-drilled={drilled}
          /**
           * ⚠️ `flex-nowrap`, overriding `Item`'s base variant.
           *
           * A row is a gutter beside a label, always on one line. Without this a
           * deeply indented row **wrapped**: the indent is `level * 10px` with no
           * cap, and past about level six the label dropped underneath its own
           * gutter — which also shrank the drag target, since `data-layer-item` is
           * on the content half.
           *
           * Overridden here rather than removed from `itemVariants`, because
           * `asset-library/asset-grid.tsx` *depends* on the base wrapping to stack
           * an `ItemHeader` over an `ItemFooter` inside one row-direction `Item`.
           * `ContentFields/field-list.tsx` overrides it locally the same way.
           */
          className={
            "p-0 w-full flex flex-nowrap gap-2 text-red cursor-pointer data-[active=true]:bg-accent opacity-50 data-[visible=true]:opacity-100 data-[hover=true]:bg-primary-foreground data-[hover=true]:border-accent-foreground hover:border-accent-foreground rounded-none items-stretch"
          }
        >
          <ItemMedia
            /**
             * The "you are inside a block" band. On the gutter rather than the row,
             * because a row background would compete with the selection highlight
             * and Tailwind's emitted order — not this class list — would decide it.
             */
            data-inside-block={!!props.insideBlock}
            className="pl-2 data-[inside-block=true]:bg-muted/60 data-[inside-block=true]:border-l-2 data-[inside-block=true]:border-l-primary/30"
            onClick={expand}
            style={{ marginLeft: `${level * 10}px` }}
          >
            <ChevronDownIcon
              size={14}
              className={cn(
                "transition-all -rotate-90",
                open && "rotate-0",
                !canExpand && "opacity-0",
              )}
            />
            <Icon />
          </ItemMedia>
          <ItemContent
            onClick={select}
            onDoubleClick={doubleClick}
            onKeyDown={keyDown}
            onMouseEnter={() => hover(true)}
            onMouseLeave={() => hover(false)}
            className={cn(
            /**
             * `min-w-0` is what lets the label truncate at all. `truncate` on
             * `ItemTitle` sets `white-space: nowrap`, so its *min-content* width is
             * the whole string — and a flex child's `min-width: auto` resolves to
             * that, so without this the row could not shrink and broke its line
             * instead. `max-w-full` caps the used width but not the min-content
             * contribution, which is why it never helped.
             */
            "min-w-0 max-w-full border-b outline-none",
            // Visible on keyboard focus only: the row is focusable so F2/Enter
            // have somewhere to land, and a ring on every click would read as a
            // second selection state next to `data-active`.
            "focus-visible:ring-ring/50 focus-visible:ring-2 focus-visible:ring-inset",
          )}
            data-layer-item
            // Focusable so F2/Enter have somewhere to land — see `keyDown`.
            tabIndex={0}
            /**
             * ⚠️ The reason Delete and ⌘D used to die on a click in this row.
             *
             * Every GrapesJS keymap is gated on `Canvas.isInputFocused()`, which
             * exempts only `['body', ...notTextable]` — and `notTextable`'s
             * defaults cover `button`/`a`/checkbox/radio, **not a
             * `<div tabindex>`**. Measured: clicking the label (or the eye, whose
             * focus delegates to this ancestor) left `document.activeElement` on
             * this div, and undo, redo, copy, paste, delete and ⌘D all went quiet
             * until focus moved. Clicking the gutter left focus on `<body>`, which
             * is why the row's left edge "worked" and the rest did not.
             *
             * **Gated on `selected`, not unconditional.** The shortcuts act on the
             * selection, not on the focused row, and the row is tabbable — so a
             * row that has focus without being selected would make Backspace
             * delete whatever is highlighted elsewhere. Clicking selects, so the
             * user's case is covered and keyboard focus alone is not.
             *
             * The rename `<Input>` below is unaffected: the gate uses `matches`,
             * not `closest`, so a focused name box is judged on its own and stays
             * correctly opaque. [ADR 0035]
             */
            {...keymapTransparent(selected)}
            ref={layerRef}
          >
            {/* `min-w-0` again: this is the second flex box between the row and
                the label, and one unshrinkable link in that chain is enough. */}
            <div className={"flex min-w-0 p-1 pr-2 gap-1 items-center"}>
              {renaming ? (
                <Input
                  autoFocus
                  defaultValue={name}
                  maxLength={LAYER_NAME_MAX}
                  className="h-6 grow px-1 py-0 text-xs select-text"
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={(event) => commitRename(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") {
                      renameCancelled.current = true;
                      event.currentTarget.blur();
                    }
                    // Keep Backspace, arrows and the rest away from the canvas'
                    // keymaps — `core:component-delete` is bound to Backspace.
                    event.stopPropagation();
                  }}
                  /**
                   * The tree drags on raw pointer events from the container, and
                   * a swipe to select text in here is indistinguishable from the
                   * start of a re-order. Stopping them at the input is what keeps
                   * editing a name from moving the component.
                   */
                  onPointerDown={(event) => event.stopPropagation()}
                  onPointerMove={(event) => event.stopPropagation()}
                  onPointerUp={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                />
              ) : (
                <ItemTitle className="truncate grow" style={itemStyle}>
                  {name}
                </ItemTitle>
              )}
              {!renaming && (
                /**
                 * ⚠️ A `<button>`, not a `<div>`, and for two reasons at once.
                 *
                 * A click on a non-focusable `<div>` in here delegates focus to
                 * the row — the `tabIndex={0}` ancestor above — which silences
                 * every keymap. A focused `<button>` is exempt from that gate in
                 * stock GrapesJS, so making these real buttons fixes the shortcuts
                 * *and* makes the controls keyboard-reachable, which they were
                 * not. Same for the padlock and the eye below. [ADR 0035]
                 */
                <button
                  type="button"
                  data-hover={selected || hovered}
                  className="opacity-0 data-[hover=true]:opacity-100 cursor-pointer"
                  onClick={(event) => {
                    event.stopPropagation();
                    startRename();
                  }}
                  aria-label="Rename layer"
                  title="Rename layer"
                >
                  <PencilIcon size={14} />
                </button>
              )}
              {isBlock && !renaming && (
                <button
                  type="button"
                  data-hover={selected || hovered}
                  className={cn(
                    "data-[hover=true]:opacity-100 cursor-pointer",
                    // An unlocked block is worth seeing without hovering; a locked
                    // one is the default and would just be forty identical padlocks.
                    locked ? "opacity-0" : "opacity-100",
                  )}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleLock();
                  }}
                  aria-label={
                    locked ? "Unlock block structure" : "Lock block structure"
                  }
                  title={
                    locked
                      ? drilled
                        ? "Drilled in — structure unlocks while you are inside. Click to unlock for good"
                        : "Structure locked. Click to unlock"
                      : "Structure unlocked. Click to lock"
                  }
                >
                  {locked ? (
                    drilled ? (
                      // Drilled: open, but muted, because it closes again by itself.
                      <LockOpenIcon size={14} className="opacity-50" />
                    ) : (
                      <LockIcon size={14} />
                    )
                  ) : (
                    <LockOpenIcon size={14} />
                  )}
                </button>
              )}
              {/* No `stopPropagation`, unlike the two above: hiding a layer
                  also selects it. Left as it was — that is a behaviour change
                  and it deserves its own decision, not a ride on this one. */}
              <button
                type="button"
                data-hover={selected || hovered}
                className={cn(
                  "data-[hover=true]:opacity-100 cursor-pointer",
                  visible ? "opacity-0" : "opacity-100",
                  renaming && "hidden",
                )}
                onClick={toggleVisibility}
                aria-label={visible ? "Hide layer" : "Show layer"}
                title={visible ? "Hide layer" : "Show layer"}
              >
                {visible ? <EyeIcon size={14} /> : <EyeOffIcon size={14} />}
              </button>
            </div>
          </ItemContent>
        </Item>
      </LayerContextMenu>
      <CollapsibleContent>
        {!!(open && components.length) && (
          <div className={cn("max-w-full", !open && "hidden")}>
            {cmpToRender}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
