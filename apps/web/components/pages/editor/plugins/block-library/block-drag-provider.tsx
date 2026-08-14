"use client";

import type { Block, Editor } from "grapesjs";
import { useEditor } from "@grapesjs/react";
import { useCallback, useEffect, useRef, useState, type JSX, type ReactElement } from "react";
import { JIT_CATEGORY_ID, type BlockFragment } from "@repo/editor/blocks";

const noop = () => {};

export type BlockDragState = {
  /**
   * Begin dragging a fetched fragment into the canvas. JIT-registers it as a
   * throwaway block so GrapesJS's own drop machinery does the work, then removes
   * it — no BlockManager bloat, and no second insertion path to keep correct.
   */
  dragFragmentStart: (
    key: string,
    fragment: BlockFragment,
    label: string,
    ev?: Event,
  ) => void;
  dragStop: (cancel?: boolean) => void;
  /** True once the drag bridge is live (after `block:custom` has fired). */
  ready: boolean;
};

const initialState: BlockDragState = {
  dragFragmentStart: noop,
  dragStop: noop,
  ready: false,
};

interface BlocksCustomEvent {
  blocks: Block[];
  container: HTMLElement;
  dragStart: (block: Block, ev?: Event) => void;
  drag: (ev: Event) => void;
  dragStop: (cancel?: boolean) => void;
}

// GrapesJS aliases the block manager as `.Blocks`, but some builds only expose
// `.BlockManager`. Resolve whichever is present at call time.
function getBlockManager(editor: Editor): Editor["Blocks"] | undefined {
  return (editor as never as { Blocks?: Editor["Blocks"] }).Blocks ??
    (editor as never as { BlockManager?: Editor["Blocks"] }).BlockManager;
}

/**
 * The drag bridge for library blocks.
 *
 * A near-twin of `asset-manager/asset-provider.tsx`, and deliberately so: that
 * file established the only insertion path in this codebase that does not
 * re-parse anything, and a second mechanism would be a second place for the
 * HTML-string trap to reappear. The difference is what gets registered — an
 * asset drags in one `{ type: 'image' }`, a block drags in a whole fragment's
 * `components` array, with its stylesheet merged separately by the caller before
 * the drag begins.
 */
export const BlockDragProvider = ({
  children,
}: {
  children: (props: BlockDragState) => ReactElement | null;
}): JSX.Element => {
  const editor = useEditor() as Editor | undefined;
  const [state, setState] = useState<BlockDragState>(initialState);

  const blocksApiRef = useRef<{
    dragStart: BlocksCustomEvent["dragStart"];
    dragStop: BlocksCustomEvent["dragStop"];
  } | null>(null);
  const tempBlockIdRef = useRef<string | null>(null);

  const clearTempBlock = useCallback(() => {
    const Blocks = editor && getBlockManager(editor);
    if (tempBlockIdRef.current && Blocks) {
      Blocks.remove(tempBlockIdRef.current);
      tempBlockIdRef.current = null;
    }
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    let cleanup: (() => void) | null = null;

    const setup = () => {
      const Blocks = getBlockManager(editor);
      if (!Blocks) {
        console.error("[BlockDragProvider] BlockManager not found on editor instance");
        return;
      }

      const dragFragmentStart: BlockDragState["dragFragmentStart"] = (
        key,
        fragment,
        label,
        ev,
      ) => {
        if (!blocksApiRef.current) return;
        // Keyed rather than timestamped so a re-drag of the same block reuses
        // the id instead of leaking one per gesture.
        const tempId = `__jit-block-${key}`;
        clearTempBlock();
        tempBlockIdRef.current = tempId;

        const block = Blocks.add(tempId, {
          label,
          // Component JSON straight through — no HTML, nothing re-parsed.
          content: fragment.components as never,
          category: JIT_CATEGORY_ID,
        });

        blocksApiRef.current.dragStart(block, ev);
      };

      const dragStop: BlockDragState["dragStop"] = (cancel) => {
        blocksApiRef.current?.dragStop(cancel);
        clearTempBlock();
      };

      const onBlocksCustom = (payload: BlocksCustomEvent) => {
        blocksApiRef.current = {
          dragStart: payload.dragStart,
          dragStop: payload.dragStop,
        };
        setState({ dragFragmentStart, dragStop, ready: true });
      };

      // Covers Esc / drop-outside-canvas cancels too, not just successful drops.
      const onNativeDragStop = () => clearTempBlock();

      editor.on(Blocks.events.custom, onBlocksCustom as never);
      editor.on("block:drag:stop", onNativeDragStop);
      (Blocks as never as { __trgCustom: () => void }).__trgCustom();

      cleanup = () => {
        editor.off(Blocks.events.custom, onBlocksCustom as never);
        editor.off("block:drag:stop", onNativeDragStop);
      };
    };

    if (getBlockManager(editor)) setup();
    else editor.on("load", setup);

    return () => {
      editor.off("load", setup);
      cleanup?.();
    };
  }, [editor, clearTempBlock]);

  useEffect(() => {
    if (!editor) return;
    editor.Config.blockManager = { ...editor.Config.blockManager, custom: true };
  }, [editor]);

  return editor ? children(state) ?? <></> : <></>;
};

export default BlockDragProvider;
