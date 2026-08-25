import { FC, useCallback, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  ArrowLeftToLineIcon,
  ArrowRightToLineIcon,
  ArrowUpToLineIcon,
  ArrowDownToLineIcon,
  MoveHorizontalIcon,
  MoveVerticalIcon,
  ScalingIcon,
} from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";

import { specifiedStyles } from "../../../../../helper/specified-styles";
import { FIELD_H } from "../field-kind";
import {
  CONSTRAINT_MODES,
  constraintStyleFor,
  constraintUnitFor,
  readConstraint,
  type Axis,
  type ConstraintMode,
} from "../../../../../constraints/constraints";

/**
 * The per-axis constraint control, in the Position group of design mode.
 *
 * ## It is a panel control, so it gates on the document and not on a mode
 *
 * Designer mode gates *canvas gestures* — a drag, a resize handle — because those
 * write a declaration from a pointer movement a customer never asked for. This
 * writes the same four properties the `left`/`top`/`right`/`bottom` fields sitting
 * beside it already write, and those are not gated. Gating this one would be
 * inconsistent and would hide it exactly when a designer opened the panel to use
 * it.
 *
 * What it *does* gate on is whether a constraint means anything: an element in
 * normal flow has no edges to pin to, so the control renders nothing until the
 * element is positioned. That is read from computed style, because in this codebase
 * `position` almost always comes from a class — the cover root is `fixed inset-0`,
 * its backdrop and overlay are `absolute inset-0` — and a gate on the `#id` rule
 * would refuse nearly everything ([ADR 0022]'s reasoning, as `free-position-gate`
 * applies it).
 *
 * ## Two rows, not a 3×3 pad
 *
 * Figma's pad expresses *pins*, and needs a dropdown beside it for the fifth state.
 * Five states per axis is a five-way choice, so it is drawn as the segmented
 * control this panel already uses twice over — the same `Tabs`-with-no-`TabsContent`
 * shape `field-radio.tsx` and the mode switcher use. Legible at 260px, which a 3×3
 * plus two dropdowns is not.
 */

type ModeOption = {
  mode: ConstraintMode;
  label: string;
  Icon: typeof ScalingIcon;
};

const OPTIONS: Record<Axis, ModeOption[]> = {
  x: [
    { mode: "start", label: "Pin left", Icon: ArrowLeftToLineIcon },
    { mode: "centre", label: "Centre horizontally", Icon: AlignCenterHorizontalIcon },
    { mode: "end", label: "Pin right", Icon: ArrowRightToLineIcon },
    { mode: "stretch", label: "Stretch horizontally", Icon: MoveHorizontalIcon },
    { mode: "scale", label: "Scale horizontally", Icon: ScalingIcon },
  ],
  y: [
    { mode: "start", label: "Pin top", Icon: ArrowUpToLineIcon },
    { mode: "centre", label: "Centre vertically", Icon: AlignCenterVerticalIcon },
    { mode: "end", label: "Pin bottom", Icon: ArrowDownToLineIcon },
    { mode: "stretch", label: "Stretch vertically", Icon: MoveVerticalIcon },
    { mode: "scale", label: "Scale vertically", Icon: ScalingIcon },
  ],
};

/** Positioned enough for an edge to mean something. */
const POSITIONED = new Set(["absolute", "fixed"]);

const isConstrainable = (component: Component | undefined): boolean => {
  const el = (component as { getEl?: () => Node | undefined } | undefined)?.getEl?.();
  if (!el || el.nodeType !== 1) return false;
  const view = (el as HTMLElement).ownerDocument?.defaultView;
  if (!view) return false;
  return POSITIONED.has(view.getComputedStyle(el as HTMLElement).position);
};

/**
 * The measurements a write needs, in the frame's coordinate space.
 *
 * `offsetParent` rather than `parentElement`: the containing block of an absolutely
 * positioned element is its nearest positioned ancestor, which is what the offsets
 * are relative to and is not always its parent. Both rects come from the same
 * document, so the canvas zoom cancels out of the differences.
 */
const measure = (component: Component, axis: Axis) => {
  const el = component.getEl() as HTMLElement | undefined;
  const frame = el?.offsetParent as HTMLElement | null | undefined;
  if (!el || !frame) return undefined;

  const box = el.getBoundingClientRect();
  const outer = frame.getBoundingClientRect();
  const horizontal = axis === "x";

  const size = horizontal ? box.width : box.height;
  const frameSize = horizontal ? outer.width : outer.height;
  const start = horizontal ? box.left - outer.left : box.top - outer.top;

  return { start, end: frameSize - start - size, size, frameSize };
};

const AxisRow: FC<{
  axis: Axis;
  mode: ConstraintMode;
  onMode: (mode: ConstraintMode) => void;
}> = ({ axis, mode, onMode }) => (
  <div className="mb-2 min-w-0">
    <div className="mb-1 text-xs text-muted-foreground capitalize">
      {axis === "x" ? "Horizontal" : "Vertical"}
    </div>
    <Tabs
      value={mode}
      onValueChange={(next) => {
        // `onValueChange` hands back a bare string; only a known mode may through.
        if ((CONSTRAINT_MODES as readonly string[]).includes(next)) {
          onMode(next as ConstraintMode);
        }
      }}
    >
      <TabsList className={cn("w-full", FIELD_H)}>
        {OPTIONS[axis].map(({ mode: value, label, Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            // Icon-only, so the accessible name has to come from here — the same
            // reason `ActionBarButton` sets one unconditionally.
            aria-label={label}
            title={label}
            /*
              Press feedback. These are icon-only targets that change the document,
              and without it a click reads as "did that register?". 150ms `ease-out`
              — the fast half of the button band — and `transform` only, so a press
              cannot reflow the row it sits in.
            */
            className="px-0 transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            <Icon className="size-3.5" />
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  </div>
);

export const ConstraintPad: FC<{ className?: string }> = ({ className }) => {
  const editor = useEditor();
  const [, bump] = useState(0);

  /**
   * Re-read on anything that can change the answer.
   *
   * `component:styleUpdate`, **not** `component:update:style`: with
   * `avoidInlineStyle` on, a style edit never touches the component's `style` prop,
   * so the latter looks right and does nothing. The same subscription
   * `SelectionHandle` makes, for the same reason.
   */
  useEffect(() => {
    const refresh = () => bump((n) => n + 1);
    const events =
      "component:selected component:deselected component:styleUpdate device:select undo redo";
    editor.on(events, refresh);
    return () => {
      editor.off(events, refresh);
    };
  }, [editor]);

  const selected = editor.getSelected();

  const write = useCallback(
    (axis: Axis, mode: ConstraintMode) => {
      const component = editor.getSelected();
      if (!component) return;

      const measured = measure(component, axis);
      if (!measured) return;

      // The unit already on the edge this mode pins wins — ADR 0030. Shared with
      // the drag, which has to answer the identical question.
      const unit = constraintUnitFor(
        axis,
        mode,
        specifiedStyles(editor, component),
      );

      const style = constraintStyleFor({ axis, mode, ...measured, unit });

      /**
       * One `addStyle` is one undo entry, and no `UndoManager.stop()` anywhere:
       * a write inside that window is **not recorded at all** — suppression, not
       * coalescing. Multi-write gestures (the free-position conversion, the
       * Freeform container toggle) coalesce through GrapesJS's magic fusion
       * instead: tracked writes in one synchronous callstack share a fusion
       * index, and `undo()` defaults to undoing the whole group ([ADR 0047]).
       */
      component.addStyle(style);
      // Debounced fields re-read on this; `addStyle` alone does not notify them.
      editor.trigger("component:styleUpdate", component, { style });
    },
    [editor],
  );

  if (!isConstrainable(selected)) return null;

  const specified = specifiedStyles(editor, selected!);

  return (
    <div
      className={cn("mb-2 flex w-full flex-col gap-1 px-1.5 min-w-0", className)}
      data-constraint-pad
    >
      {(["x", "y"] as Axis[]).map((axis) => (
        <AxisRow
          key={axis}
          axis={axis}
          mode={readConstraint(axis, specified)}
          onMode={(mode) => write(axis, mode)}
        />
      ))}
    </div>
  );
};
