import type { GhostSpec, IndicatorSpec } from "./drop-preview";

export type DropPreviewFrame = {
  indicator: IndicatorSpec | null;
  ghost: GhostSpec | null;
};

/** Fired whenever the frame changes — a new sorter position, or the drag ending. */
export const DROP_PREVIEW_EVENT = "drop:preview";

/** Nothing to draw. Shared, so an idle render is referentially stable. */
export const EMPTY_FRAME: DropPreviewFrame = { indicator: null, ghost: null };

/**
 * The current frame, held per editor rather than in React state.
 *
 * ⚠️ **Not a preference — the only place this can live** (the SnapGuides store's
 * reasoning, verbatim): `Layout` builds its `renderToCanvas` renderer inside a
 * `useMemo` keyed on the editor context value, which carries
 * `isComponentSelected` and flips on **every selection**. A drag begins by
 * selecting, so every canvas overlay is unmounted and remounted mid-gesture —
 * the instance that receives the first `sorter:drag` is not the instance that
 * renders the last one. React state would be discarded in between.
 */
const frames = new WeakMap<object, DropPreviewFrame>();

export const getDropPreviewFrame = (editor: unknown): DropPreviewFrame =>
  (editor ? frames.get(editor as object) : undefined) ?? EMPTY_FRAME;

export const setDropPreviewFrame = (
  editor: unknown,
  frame: DropPreviewFrame,
): void => {
  if (!editor) return;
  frames.set(editor as object, frame);
  (editor as { trigger?: (event: string) => void }).trigger?.(
    DROP_PREVIEW_EVENT,
  );
};

/**
 * Clear, but only when something is showing — a drag over dead space publishes
 * nothing new, and skipping the write keeps it from triggering a React render
 * on every mouse-move.
 */
export const clearDropPreviewFrame = (editor: unknown): void => {
  const current = getDropPreviewFrame(editor);
  if (!current.indicator && !current.ghost) return;
  setDropPreviewFrame(editor, EMPTY_FRAME);
};
