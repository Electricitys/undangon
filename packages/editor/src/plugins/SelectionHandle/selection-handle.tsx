"use client";

import { FC, PointerEvent as ReactPointerEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import { MoveIcon, RotateCwIcon } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";

import {
  canFreeDragNow,
  designerModeIsOn,
  elementOf,
  isDenied,
} from "../FreePosition/free-position-gate";
import { screenToFrame } from "../CanvasMenu/frame-to-screen";
import { parseRotate, pointerAngle, rotateStyleFor, rotationFor } from "./rotation";

/**
 * The handle on the selection — a move grip, and a rotate grip in Designer mode.
 *
 * ## Why it is portalled into GrapesJS' own tools element
 *
 * `CommandSelectComponent.updateToolsGlobal` sets `top`, `left`, `width` and
 * `height` on `Canvas.getToolsEl()` from the selected element's measured box, and
 * re-runs on selection, on frame scroll (`onFrameScroll` → `updateTools` →
 * `updateGlobalPos`), on zoom and on a container resize. It is the box GrapesJS
 * already keeps glued to the selection — the resizer rides in it for exactly this
 * reason.
 *
 * So this component needs **no coordinate maths and no reposition listeners**: a
 * child at `left: 50%; top: 100%` is centred under the selection by construction,
 * and stays there because something else is doing the tracking. `frameToScreen`
 * and a `position: fixed` anchor — what `plugins/CanvasMenu` has to do, because a
 * right-click has no tracked box — would be a second implementation of a job
 * already done.
 *
 * The offsets are in screen pixels, not frame pixels, so the handle is a constant
 * size at every zoom. That is the right behaviour for chrome and comes free here.
 *
 * ## What it does not do
 *
 * **In flow mode the move grip is a badge, not a handle.** A drag started from
 * outside the iframe reaches `tlb-move`'s non-absolute branch, which arms
 * `initSorterFromModels` — a sorter that takes no start point and simply follows
 * the pointer once it enters the canvas. That is click-to-pick-up /
 * click-to-place, not a drag, and it is the specific thing [ADR 0028] refused
 * when it refused a Move button. Designer mode's drag is `core:component-drag`,
 * which *does* work from a button, so there the grip is live.
 *
 * The badge is not decoration: with the floating toolbar gone there was nothing at
 * all saying an element could be dragged, or which kind of drag it would get.
 */

/** Distance from the selection's bottom edge to the pill, in screen px. */
const OFFSET_PX = 8;

type Gesture = {
  component: Component;
  centreX: number;
  centreY: number;
  startRotation: number;
  startPointerAngle: number;
};

export const SelectionHandle: FC = () => {
  const editor = useEditor();

  /**
   * Read on mount, then kept in sync.
   *
   * `Layout` rebuilds its `renderToCanvas` renderer from a `useMemo` keyed on the
   * editor context value, and that value changes on **every selection** — so this
   * component is unmounted and remounted by the very act it exists to respond to.
   * Starting from `editor.getSelected()` rather than `null` is what lets it arrive
   * late and still be correct; the subscription covers a selection that changes
   * without a remount.
   */
  const [component, setComponent] = useState<Component | undefined>(() =>
    editor.getSelected(),
  );

  /**
   * One subscription, deliberately broad.
   *
   * Everything this component shows is derived at render time from live readings —
   * the selection, its effective `position`, the mode, the stored angle — so the
   * only question is *when to look again*. Naming one precise event was the first
   * attempt and it was wrong: the grip stayed inert on a freshly freed element
   * because *Free position* writes through `addStyle`, and the handle had rendered
   * while the element was still `static` with nothing to tell it otherwise.
   *
   * So: a list that certainly covers it, and a counter to force the re-read.
   *
   * - `component:styleUpdate` — a style write landed. **Not**
   *   `component:update:style`, which is a real event name and the wrong one: with
   *   `avoidInlineStyle` on (the default) a style edit never touches the `style`
   *   prop, so it listens to nothing.
   * - `canvas:tools:update` — GrapesJS just repositioned its own selection chrome,
   *   i.e. the selection's box moved or resized.
   * - `command:run` / `command:stop` — the Designer mode toggle is a command, and
   *   without these the handle kept whichever mode it first rendered in.
   *
   * The render is a pill and a couple of reads, so re-running it more often than
   * strictly necessary is far cheaper than working out the minimal set and being
   * subtly wrong about it again.
   */
  const [, bump] = useState(0);

  useEffect(() => {
    const refresh = () => {
      setComponent(editor.getSelected());
      bump((n) => n + 1);
    };
    const events =
      "component:selected component:deselected component:remove " +
      "component:styleUpdate canvas:tools:update device:select " +
      "command:run command:stop";

    refresh();
    editor.on(events, refresh);
    return () => {
      editor.off(events, refresh);
    };
  }, [editor]);

  const rotation = parseRotate(component?.getStyle()?.rotate);

  const el = component ? elementOf(component) : undefined;
  const tools = (() => {
    try {
      return editor.Canvas.getToolsEl();
    } catch {
      return undefined;
    }
  })();

  if (!component || !el || !tools) return null;
  if (component.get("type") === "wrapper" || !component.parent()) return null;
  if (isDenied(el)) return null;

  const designer = designerModeIsOn(editor);
  /**
   * The verdict, not the stamped attribute.
   *
   * `DRAG_ATTR` is written from a `queueMicrotask` flush, so straight after a
   * selection — or straight after *Free position* runs — it is still absent, and a
   * raw DOM write is not a signal React can re-render on. Reading it here left the
   * grip permanently inert on a freshly freed element.
   */
  const canMove = designer && canFreeDragNow(editor, component);
  // Rotation needs no positioning — a tilted photograph in normal flow is a
  // perfectly ordinary thing to want — so it is offered on anything selected
  // while Designer mode is on, rather than only on a freed element.
  const canRotate = designer;

  /**
   * Start a free drag from a grip that lives outside the iframe.
   *
   * The pointer position has to be translated into the frame's own pixels first:
   * `core:component-drag` reads `clientX/clientY` from this event and then tracks
   * real `mousemove`s inside the frame, so an untranslated start point puts the
   * element off by the frame's offset — and off by the zoom on top of it. See
   * `screenToFrame`.
   */
  const startMove = (event: ReactPointerEvent) => {
    if (!canMove) return;
    event.preventDefault();
    event.stopPropagation();

    const frame = editor.Canvas.getFrameEl();
    if (!frame) return;

    const { x, y } = screenToFrame(
      frame.getBoundingClientRect(),
      frame.offsetWidth,
      event.clientX,
      event.clientY,
    );

    editor.runCommand("tlb-move", {
      target: component,
      // A plain object rather than the React event: `Dragger` only reads
      // `clientX`/`clientY` off it, and `tlb-move` checks `type === "dragstart"`
      // to decide whether this was a native drag — which it was not.
      event: { clientX: x, clientY: y },
    });
  };

  /**
   * Rotate, on listeners bound to `window` rather than to this element.
   *
   * Deliberately imperative: the drag outlives this component. Anything that
   * re-selects — and `tlb-move`'s own end handler calls `setSelected` — remounts
   * every canvas overlay, so a gesture owned by React state or by JSX handlers
   * would be torn off halfway through. This is the same hazard
   * `plugins/CanvasMenu/request.ts` exists for.
   */
  const startRotate = (event: ReactPointerEvent) => {
    if (!canRotate) return;
    event.preventDefault();
    event.stopPropagation();

    const box = el.getBoundingClientRect();
    const frame = editor.Canvas.getFrameEl();
    if (!frame) return;
    const frameRect = frame.getBoundingClientRect();
    const scale = frame.offsetWidth > 0 ? frameRect.width / frame.offsetWidth : 1;

    // The element's centre, in top-document pixels — the pointer arrives in the
    // same space, so the angle needs no further conversion.
    const gesture: Gesture = {
      component,
      centreX: frameRect.left + (box.left + box.width / 2) * scale,
      centreY: frameRect.top + (box.top + box.height / 2) * scale,
      startRotation: parseRotate(component.getStyle()?.rotate),
      startPointerAngle: 0,
    };
    gesture.startPointerAngle = pointerAngle(
      gesture.centreX,
      gesture.centreY,
      event.clientX,
      event.clientY,
    );

    const um = editor.UndoManager;
    // One undo entry for the whole turn: suspend tracking through the move
    // stream, then let the final write register with the pre-gesture state as its
    // `before`. The same shape the *Free position* action uses.
    um.stop();

    const move = (ev: PointerEvent) => {
      const next = rotationFor({
        startRotation: gesture.startRotation,
        startPointerAngle: gesture.startPointerAngle,
        pointerAngle: pointerAngle(
          gesture.centreX,
          gesture.centreY,
          ev.clientX,
          ev.clientY,
        ),
        snap: ev.shiftKey,
      });
      gesture.component.addStyle(rotateStyleFor(next), { avoidStore: true });
    };

    const end = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      move(ev);
      um.start();
      // The stored write, outside the suspension, so it is the undoable one.
      gesture.component.addStyle(
        rotateStyleFor(parseRotate(gesture.component.getStyle()?.rotate)),
      );
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  return createPortal(
    <div
      // `pointer-events-auto`, because the tools element is a passive overlay and
      // the resizer beside us re-enables them the same way.
      className="pointer-events-auto absolute left-1/2 top-full z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/20 bg-neutral-900/90 px-1 py-0.5 text-white shadow-md backdrop-blur-sm"
      style={{ marginTop: OFFSET_PX }}
      data-srg-handle={designer ? "designer" : "flow"}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={canMove ? "Drag to move" : "Draggable"}
            data-action="move"
            data-live={canMove ? "true" : "false"}
            className={`flex size-6 items-center justify-center rounded-full ${
              canMove ? "cursor-move hover:bg-white/15" : "cursor-default"
            }`}
            onPointerDown={startMove}
          >
            <MoveIcon className="size-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {canMove ? "Drag to move freely" : "Drag the element to reorder"}
        </TooltipContent>
      </Tooltip>

      {canRotate && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Drag to rotate"
              data-action="rotate"
              data-live="true"
              className="flex size-6 cursor-grab items-center justify-center rounded-full hover:bg-white/15"
              onPointerDown={startRotate}
            >
              <RotateCwIcon className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {Math.round(rotation)}° — drag to rotate, Shift to snap
          </TooltipContent>
        </Tooltip>
      )}
    </div>,
    tools,
  );
};
