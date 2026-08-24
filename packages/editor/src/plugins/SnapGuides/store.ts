import type { SnapDistance, SnapLine } from "./snap-guides";

export type SnapFrame = {
  lines: SnapLine[];
  distances: SnapDistance[];
};

/** Fired whenever the frame changes — a new drag position, or the drag ending. */
export const SNAP_GUIDES_EVENT = "snap:guides";

/** Nothing to draw. A shared constant so an idle render is referentially stable. */
export const EMPTY_FRAME: SnapFrame = { lines: [], distances: [] };

/**
 * The current frame's guides, held per editor rather than in React state.
 *
 * ⚠️ **Not a preference — the only place this can live.** `Layout` builds its
 * `renderToCanvas` renderer inside a `useMemo` keyed on the editor context value,
 * and that value carries `isComponentSelected`, which flips on **every selection**.
 * A drag begins by selecting, so every canvas overlay is unmounted and remounted
 * mid-gesture: the instance that receives the first `dmode:move` is not the instance
 * that renders the last one. React state would be discarded in between.
 *
 * Same shape as `CanvasMenu/request.ts` and `Layers/drill.ts`: a `WeakMap` keyed on
 * the editor, so two editors on one page cannot see each other's guides and neither
 * is retained after teardown.
 */
const frames = new WeakMap<object, SnapFrame>();

export const getSnapFrame = (editor: unknown): SnapFrame =>
  (editor ? frames.get(editor as object) : undefined) ?? EMPTY_FRAME;

export const setSnapFrame = (editor: unknown, frame: SnapFrame): void => {
  if (!editor) return;
  frames.set(editor as object, frame);
  (editor as { trigger?: (event: string) => void }).trigger?.(
    SNAP_GUIDES_EVENT,
  );
};

/**
 * Clear, but only if something is showing.
 *
 * `dmode:end` is not the only path to an empty frame — every dragged pixel that
 * matches nothing also clears. Skipping the write when it is already empty keeps an
 * unsnapped drag from triggering a React render on every mouse-move.
 */
export const clearSnapFrame = (editor: unknown): void => {
  const current = getSnapFrame(editor);
  if (!current.lines.length && !current.distances.length) return;
  setSnapFrame(editor, EMPTY_FRAME);
};
