import type { Component, Editor, Plugin } from "grapesjs";

import {
  ghostAt,
  ghostSpecFor,
  indicatorFor,
  type GhostSpec,
  type Placement,
  type Rect,
  type SorterDim,
} from "./drop-preview";
import { LIFTED_ATTR } from "./drop-preview-canvas-css";
import { clearDropPreviewFrame, setDropPreviewFrame } from "./store";

/**
 * Collect the drop preview's frames off the sorter's own events ([ADR 0048]).
 *
 * ## The `active` gate is the whole safety story
 *
 * `sorter:drag:start` is also fired by GrapesJS's LayerManager sorter. This
 * repo's Layers panel is custom React and never instantiates it — today — but a
 * GrapesJS upgrade could change that silently, so nothing here reacts to sorter
 * events unless a **canvas** drag opened the gate first:
 * `component:drag:start` (the tlb-move path; verified to fire *before*
 * `sorter:drag:start`) or `block:drag:start` (the Blocks panel). Every other
 * sorter is inert by construction rather than by DOM sniffing.
 *
 * ## Every exit funnels through `sorter:drag:end`
 *
 * Drop, Escape (`Sorter.rollback`), and drop-on-nothing all reach
 * `finalizeMove`, which always fires it — verified in 0.23.2.
 * `component:drag:end` and `block:drag:stop` are wired as belt-and-braces. The
 * cleanup removes the lift attribute from every element it stamped, guarding
 * `isConnected` because a drop re-renders the moved component's view.
 */
export const GjsPluginDropPreview: Plugin = (editor: Editor) => {
  let active: "component" | "block" | null = null;
  let ghostBase: GhostSpec | null = null;
  let liftedEls: HTMLElement[] = [];

  const elementOf = (component: Component): HTMLElement | undefined => {
    const el = component.getEl?.() as Node | undefined;
    return el && el.nodeType === 1 ? (el as HTMLElement) : undefined;
  };

  const rectOf = (el: HTMLElement): Rect | undefined => {
    try {
      const pos = editor.Canvas.getElementPos(el, { noScroll: 1 } as never);
      return pos
        ? { top: pos.top, left: pos.left, width: pos.width, height: pos.height }
        : undefined;
    } catch {
      return undefined;
    }
  };

  editor.on(
    "component:drag:start",
    ({ target }: { target?: Component } = {}) => {
      if (!target) return;
      const el = elementOf(target);
      if (!el) return;

      active = "component";

      const rect = rectOf(el);
      ghostBase = rect
        ? ghostSpecFor(rect, target.getName?.() ?? "Element")
        : null;

      /*
       * The lift. Mirrors `handleDragStart`'s `modelsToMove`: a drag on a
       * selected element moves the whole selection, so the whole selection dims.
       * Raw DOM writes, never `addAttributes` — one drag must not mint model
       * entries ([ADR 0022]'s channel argument, via EmptyState).
       */
      const selected = editor.getSelectedAll();
      const moving = selected.includes(target) ? selected : [target];
      liftedEls = moving
        .map((component) => elementOf(component))
        .filter((node): node is HTMLElement => !!node);
      for (const lifted of liftedEls) lifted.setAttribute(LIFTED_ATTR, "");
    },
  );

  editor.on("block:drag:start", () => {
    active = "block";
    ghostBase = null;
  });

  editor.on(
    "sorter:drag",
    (payload: {
      target?: HTMLElement | null;
      dims?: SorterDim[];
      pos?: { index: number; placement: Placement };
      x?: number;
      y?: number;
    }) => {
      if (!active) return;

      const dims = payload.dims ?? [];
      const pos = payload.pos;

      // The target's own rect is only needed for the `inside` rect, and only
      // measurable when the sorter actually has a target.
      const needsTargetRect = pos?.placement === "inside" || dims.length === 0;
      const targetRect =
        needsTargetRect && payload.target ? rectOf(payload.target) : undefined;

      /*
       * Over a dead zone the sorter reports `target: null` — the indicator
       * clears (there is no slot to promise) but the ghost persists (the
       * designer is still holding the thing).
       */
      const indicator = payload.target
        ? indicatorFor(dims, pos, targetRect)
        : null;

      setDropPreviewFrame(editor, {
        indicator,
        ghost:
          active === "component" && typeof payload.x === "number"
            ? ghostAt(ghostBase, payload.x, payload.y ?? 0)
            : null,
      });
    },
  );

  const cleanup = (): void => {
    if (!active && !liftedEls.length) return;
    active = null;
    ghostBase = null;
    for (const lifted of liftedEls) {
      if (lifted.isConnected) lifted.removeAttribute(LIFTED_ATTR);
    }
    liftedEls = [];
    clearDropPreviewFrame(editor);
  };

  editor.on("sorter:drag:end", cleanup);
  editor.on("component:drag:end", cleanup);
  editor.on("block:drag:stop", cleanup);
};
