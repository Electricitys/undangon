import * as React from "react";
import { LayersResultProps, useEditor } from "@grapesjs/react";
import type { Component, Editor } from "grapesjs";
import { useRef, useState } from "react";
import LayerItem from "./layer-item";
import { cn } from "@repo/ui/lib/utils";
import { LayersIcon } from "lucide-react";
import { isCollectionItem } from "../../../blocks/collection-item";
import { drilledAncestor } from "../drill";

type DragRect = {
  y: number;
  h: number;
  pointerInside: boolean;
};

const wrapGridStyle = {
  touchAction: "none",
};

const LAYER_PAD = 5;

const getDragTarget = (ev: React.PointerEvent) => {
  const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement;
  const elLayer = el?.closest("[data-layer-item]") as HTMLElement;
  return {
    el: elLayer,
    cmp: (elLayer as any)?.__cmp as Component,
  };
};

type CanMoveResult = ReturnType<Editor["Components"]["canMove"]>;

/**
 * `CanMoveReason.SourceReject` — the source's own `draggable` said no, while the
 * target was perfectly willing to accept it.
 *
 * Written as a literal because grapesjs declares that enum but does not export it.
 * Pinned by a test that asks `Components.canMove` for the reason a
 * `draggable: false` source is refused, so a core renumbering fails loudly here
 * instead of silently locking or silently unlocking every block in the editor.
 */
const REASON_SOURCE_REJECT = 1;

/**
 * The drill-in escape hatch, and the whole of it.
 *
 * A block's internals are `draggable: false` so a customer retyping a line cannot
 * drag it out of the block. A designer who has explicitly drilled into that block
 * wants the opposite — to re-order what is inside it — and this is where the two
 * are reconciled: while the block is drilled, a move whose *only* objection was
 * the source's `draggable` is allowed, provided both ends sit inside that same
 * block.
 *
 * It is a **read**. Nothing here writes `draggable` back to true, and that is the
 * point: `avoidDefaults: true` means a flag flipped for the duration of a mode
 * gets serialized into `invitations.data` by the next save — and, through
 * `serializeBlock`, into blocks sold on the marketplace. See
 * `docs/features/block-locking.md`, which rejected exactly that. Because nothing
 * is written, "the drill ends when you leave the block" needs no cleanup to be
 * true, and the canvas sorter is untouched: dragging internals *there* still
 * needs the real, persisted unlock behind the padlock.
 *
 * Two guarantees fall out for free. The target's own `droppable` is still
 * honoured, because only the source half of the verdict is softened. And a node
 * can never leave its block, because the target has to resolve to the same
 * drilled boundary as the source.
 */
const permitInsideDrilledBlock = (
  editor: Editor,
  verdict: CanMoveResult,
  source?: Component | null,
  target?: Component | null,
): CanMoveResult => {
  if (verdict.result || verdict.reason !== REASON_SOURCE_REJECT) return verdict;
  if (!source || !target) return verdict;

  /**
   * A repeat's template item is `draggable: false` for an unrelated reason: a
   * collection holds exactly one, and losing it kills the block permanently and
   * unrecoverably (ADR 0014). That one is never softened, by anything.
   */
  if (isCollectionItem(source)) return verdict;

  const block = drilledAncestor(editor, source);
  if (!block || block === source) return verdict;
  if (drilledAncestor(editor, target) !== block) return verdict;

  return { ...verdict, result: true };
};

interface CanMove extends Partial<Omit<CanMoveResult, "source">> {
  canMoveInside?: CanMoveResult;
  source?: Component | null;
  index?: number;
}

export default function LayerManager({
  root,
}: Omit<LayersResultProps, "Container">) {
  const editor = useEditor();
  const [pointerDown, setPointerDown] = useState(false);
  const [canMoveRes, setCanMoveRes] = useState<CanMove>({});
  const [cmpPointerOver, setCmpPointerOver] = useState<Component>();
  const [dragging, setDragging] = useState<Component>();
  const [dragParent, setDragParent] = useState<Component>();
  const [dragRect, setDragRect] = useState<DragRect>();
  const indicatorRef = useRef<HTMLDivElement>(null);
  const { Components } = editor;

  const onDragStart = () => {
    setPointerDown(true);
  };

  const onDragMove = (ev: React.PointerEvent) => {
    if (!pointerDown) return;
    const { cmp, el: elLayer } = getDragTarget(ev);
    if (!elLayer || !cmp) return;
    const layerRect = elLayer.getBoundingClientRect();
    const layerH = elLayer.offsetHeight;
    const layerY = elLayer.offsetTop;
    const pointerY = ev.clientY;
    const isBefore = pointerY < layerRect.y + layerH / 2;
    const cmpSource = !dragging ? cmp : dragging;
    const cmpTarget = cmp.parent();
    const cmpIndex = cmp.index() + (isBefore ? 0 : 1);
    if (!dragging) setDragging(cmp);
    setCmpPointerOver(cmp);
    const canMove = permitInsideDrilledBlock(
      editor,
      Components.canMove(cmpTarget!, cmpSource, cmpIndex),
      cmpSource,
      cmpTarget,
    );
    const canMoveInside = permitInsideDrilledBlock(
      editor,
      Components.canMove(cmp, cmpSource),
      cmpSource,
      cmp,
    );
    const canMoveRes: CanMove = {
      ...canMove,
      canMoveInside,
      index: cmpIndex,
    };
    let pointerInside = false;
    if (
      canMoveInside.result &&
      pointerY > layerRect.y + LAYER_PAD &&
      pointerY < layerRect.y + layerH - LAYER_PAD
    ) {
      pointerInside = true;
      canMoveRes.target = cmp;
      delete canMoveRes.index;
    }
    setDragParent(pointerInside ? cmp : undefined);
    setCanMoveRes(canMoveRes);
    setDragRect({
      pointerInside,
      y: layerY + (isBefore ? 0 : layerH),
      h: layerH,
    });
  };
  const onDragEnd = () => {
    if (canMoveRes?.result)
      canMoveRes.source?.move(canMoveRes.target!, { at: canMoveRes.index });
    setCanMoveRes({});
    setPointerDown(false);
    setDragging(undefined);
    setCmpPointerOver(undefined);
    setDragParent(undefined);
    setDragRect(undefined);
  };

  const dragLevel = (cmpPointerOver ? cmpPointerOver.parents() : []).length;
  const showIndicator = !!(
    dragging &&
    dragRect &&
    canMoveRes?.result &&
    !dragRect.pointerInside
  );
  const indicatorStyle = showIndicator
    ? { top: dragRect.y, left: 0, marginLeft: dragLevel * 10 + 20 }
    : {};

  return (
    <>
      <h2 className="h-11 border-b text-sm flex gap-2 items-center px-2">
        <LayersIcon className="size-4" />
        Layers
      </h2>
      <div
        // No overflow of its own: the panel's `ScrollArea` owns both axes ("scroll at
        // the viewport" in `Layers/content.tsx`). It used to carry `overflow-y-auto`
        // as well, which made a second vertical scroller nested inside the first.
        className="gjs-custom-layer-manager h-full text-sm text-left select-none relative"
        style={wrapGridStyle}
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
      >
        {!!root && (
          <LayerItem
            component={root}
            level={-1}
            draggingCmp={dragging}
            dragParent={dragParent}
          />
        )}
        {showIndicator && (
          <div
            ref={indicatorRef}
            className={cn("absolute w-full h-0.5 bg-yellow-400 transition-all")}
            style={indicatorStyle}
          ></div>
        )}
      </div>
    </>
  );
}
