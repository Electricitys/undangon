import type { Editor, Plugin } from "grapesjs";

import { designerModeIsOn } from "../FreePosition/free-position-gate";
import {
  mergeSnapLines,
  snapDistanceFor,
  snapLineFor,
  type DragGuide,
  type SnapDistance,
  type SnapLine,
} from "./snap-guides";
import { clearSnapFrame, setSnapFrame } from "./store";

/**
 * Collect the frame's guides off GrapesJS' own drag events.
 *
 * ## Why there is an accumulator rather than one handler
 *
 * `CommandComponentDrag.onDrag` does two things per frame, in this order:
 * `renderGuideInfo` — which fires **`dmode:active` once per matched guide** — and
 * then `dmode:move`, once. So a frame arrives as *N then 1*, and the only way to
 * publish a whole frame at a time is to accumulate the actives and flush on the
 * move. Publishing per active would repaint the overlay N times a frame and show a
 * partial set in between.
 *
 * Measured against 0.23.2, not assumed.
 *
 * ## Nothing here needs turning on
 *
 * Core's `tlb-move` already passes `guidesInfo: 1` (as does `Droppable.handleDragEnter`),
 * so `dmode:active` fires on every drag with no configuration from us. What *is*
 * configured is the opposite: `skipGuidesRender` in `default-options.ts` suppresses
 * GrapesJS' own labels, which were rendering all along. It guards
 * `renderSingleGuideInfo` only and never the trigger — which is what lets this take
 * the numbers while leaving the DOM to us.
 *
 * `environments: ["editor"]`: a guide is an affordance that exists only during a
 * gesture. It writes nothing, so a published page needs none of it.
 */
export const GjsPluginSnapGuides: Plugin = (editor: Editor) => {
  let lines: SnapLine[] = [];
  let distances: SnapDistance[] = [];

  /**
   * ⚠️ **Designer mode only, and this is correctness rather than taste.**
   *
   * `dmode:*` fires for the block-drop path too — `Droppable.handleDragEnter` runs
   * the same command with the same `guidesInfo`. But that drop goes through the flow
   * Sorter, which inserts the element where the *tree* says and discards the dragged
   * coordinates entirely. Drawing an alignment rule there would promise a placement
   * the layout is never going to keep.
   *
   * A free drag is the only gesture whose snapped position survives, which is
   * exactly the gesture designer mode grants — the same gate `Resize` asks.
   */
  const showing = () => designerModeIsOn(editor);

  editor.on(
    "dmode:active",
    (opts: {
      guide?: DragGuide;
      matched?: DragGuide;
      posFirst?: number;
      posSecond?: number;
      size?: number;
      sizeRaw?: number;
    }) => {
      const { guide, matched } = opts;
      if (!showing() || !guide || !matched) return;

      const line = snapLineFor(guide, matched);
      if (line) lines.push(line);

      const distance = snapDistanceFor(opts);
      if (distance) distances.push(distance);
    },
  );

  /**
   * ⚠️ **A frame with no match does not clear immediately, and this is the single
   * least obvious thing here.**
   *
   * GrapesJS reports a match on *alternating* frames while the pointer is moving.
   * Measured over one snapped drag, `guidesMatched.length` per frame came out
   * `[0,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0]`. It is not noise, it is `Dragger.snapGuides`
   * working as written: acquiring the lock sets `active`, the next frame's
   * `isPointIn(delta, trg.lock)` finds the pointer has moved on and releases it, and
   * the frame after re-acquires. Mirroring that literally draws a rule that strobes
   * at 30Hz — which is exactly what GrapesJS' own labels do, and part of why they
   * read as debug scaffolding.
   *
   * So a match publishes at once and a miss only *starts a timer*. Anything shorter
   * than the hold is the release half of that cycle and is ignored; genuinely
   * leaving an alignment clears a beat later, which is imperceptible against the
   * gesture. `dmode:end` cancels and clears outright, so nothing survives a drag.
   */
  const HOLD_MS = 200;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  const cancelHold = () => {
    if (holdTimer === undefined) return;
    clearTimeout(holdTimer);
    holdTimer = undefined;
  };

  editor.on("dmode:move", () => {
    if (lines.length || distances.length) {
      cancelHold();
      setSnapFrame(editor, { lines: mergeSnapLines(lines), distances });
      lines = [];
      distances = [];
      return;
    }

    // Already counting down, or already showing nothing: either way, nothing to do.
    // `clearSnapFrame` bails on an empty frame, so an unsnapped drag never renders.
    if (holdTimer === undefined) {
      holdTimer = setTimeout(() => {
        holdTimer = undefined;
        clearSnapFrame(editor);
      }, HOLD_MS);
    }
  });

  /**
   * ⚠️ Reset the accumulator here too, not just the published frame.
   *
   * `dmode:end` can arrive after actives that never reached a `move` — Escape
   * cancels mid-frame — and a stale entry left in the array would be published as
   * part of the *next* gesture's first frame, drawing a rule for an element that is
   * no longer involved.
   */
  editor.on("dmode:end", () => {
    cancelHold();
    lines = [];
    distances = [];
    clearSnapFrame(editor);
  });
};
