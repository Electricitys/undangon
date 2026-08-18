import type { Component, Editor } from "grapesjs";
import { useEffect, useState } from "react";

import { isDrilled, isRevealed, LAYER_DRILL_EVENT } from "../drill";

/**
 * Subscribes one row to the panel's reveal/drill state.
 *
 * One editor-wide event rather than one per component, because a single drill
 * changes several rows at once — the block's, plus every descendant that appears
 * beneath it. The rows that did not change re-read an identical pair of booleans
 * and React bails out of the `setState`, so the broadcast costs nothing.
 *
 * Deliberately the same `useState` + `editor.on` shape as the `layer:component`
 * subscription next to it, rather than `useSyncExternalStore`, which nothing else
 * in this repo uses.
 */
export const useDrillState = (editor: Editor, component: Component) => {
  const [state, setState] = useState(() => ({
    revealed: isRevealed(editor, component),
    drilled: isDrilled(editor, component),
  }));

  useEffect(() => {
    const sync = () => {
      const next = {
        revealed: isRevealed(editor, component),
        drilled: isDrilled(editor, component),
      };
      setState((prev) =>
        prev.revealed === next.revealed && prev.drilled === next.drilled
          ? prev
          : next,
      );
    };

    // The component identity can change under a reused row, so re-read on bind.
    sync();
    editor.on(LAYER_DRILL_EVENT, sync);
    return () => {
      editor.off(LAYER_DRILL_EVENT, sync);
    };
  }, [editor, component]);

  return state;
};
