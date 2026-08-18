import type { Component, Editor } from "grapesjs";
import { useEffect, useState } from "react";

import { closestGroupBoundary, isSubtreeLocked } from "../../../blocks/lock";

/**
 * Whether a block's internals are currently fixed in place, kept in step with the
 * model.
 *
 * The subscription is the awkward part. `LayerManager` re-emits `layer:component`
 * for `open`, `status`, `locked`, `custom-name`, `components` and `classes` only —
 * `draggable` is not on that list, and `draggable` is exactly what the lock is. So
 * this listens to `component:update:draggable` directly and filters to updates
 * that landed inside *this* block, which also means the padlock follows an undo:
 * `core:toggle-block-lock` writes to the model like any other edit, so Cmd+Z
 * reverses it and the icon has to notice.
 *
 * `enabled` is false for every non-block row, so the listener exists once per
 * block rather than once per node in the tree.
 */
export const useBlockLock = (
  editor: Editor,
  component: Component,
  enabled: boolean,
) => {
  const [locked, setLocked] = useState(() =>
    enabled ? isSubtreeLocked(component) : true,
  );

  useEffect(() => {
    if (!enabled) return;

    const sync = (changed: Component) => {
      // `draggable` is set on the internals, never on the block itself, so the
      // question is always "did that happen inside me".
      if (closestGroupBoundary(changed) !== component) return;
      setLocked(isSubtreeLocked(component));
    };

    setLocked(isSubtreeLocked(component));
    editor.on("component:update:draggable", sync);
    return () => {
      editor.off("component:update:draggable", sync);
    };
  }, [editor, component, enabled]);

  return locked;
};
