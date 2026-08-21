import type { Component } from "grapesjs";

export type CanvasMenuRequest = {
  component: Component;
  /** Pointer position **inside the frame**; the view translates it. */
  clientX: number;
  clientY: number;
};

/** Fired whenever the pending request changes — opened, retargeted or cleared. */
export const CANVAS_MENU_EVENT = "canvas:menu";

/**
 * The open menu, held per editor rather than in React state.
 *
 * ⚠️ **This is not a preference; it is the only place the state can live.**
 * `Layout` builds its `renderToCanvas` renderer inside a `useMemo` keyed on the
 * editor context value, so every change to that value — including the
 * `isComponentSelected` flag that flips on *every selection* — produces a new
 * component type and React **unmounts and remounts** every canvas overlay. A
 * right-click selects, so the menu's own `useState` was reliably discarded
 * between the click and the next render: the instance that received the event
 * was never the instance that rendered.
 *
 * Keeping the request here makes that irrelevant. A remounted view reads the
 * current value on mount and carries on, which is also why the initial state is
 * a reader rather than `null`.
 *
 * Same shape as `plugins/Layers/drill.ts`: a `WeakMap` keyed on the editor, so
 * two editors on one page cannot see each other's state and neither is retained
 * after teardown.
 */
const requests = new WeakMap<object, CanvasMenuRequest | null>();

export const getMenuRequest = (editor: unknown): CanvasMenuRequest | null =>
  (editor ? requests.get(editor as object) : null) ?? null;

export const setMenuRequest = (
  editor: unknown,
  request: CanvasMenuRequest | null,
): void => {
  if (!editor) return;
  requests.set(editor as object, request);
  (editor as { trigger?: (event: string) => void }).trigger?.(
    CANVAS_MENU_EVENT,
  );
};

export const closeMenu = (editor: unknown): void =>
  setMenuRequest(editor, null);
