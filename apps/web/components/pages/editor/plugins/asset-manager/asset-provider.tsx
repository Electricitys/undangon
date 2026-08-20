// asset-provider.tsx
import type { Editor, Block } from "grapesjs";
import { useEditor } from "@grapesjs/react";
import { JIT_CATEGORY_ID } from "@repo/editor/blocks";
import { LOTTIE_TYPE } from "@repo/editor/plugins/Lottie";
import { toast } from "sonner";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type JSX,
} from "react";

const noop = () => {};
function isFunction(fn: unknown): fn is (...args: any[]) => any {
  return typeof fn === "function";
}

// ---- your own external asset shape, fully decoupled from GrapesJS's Asset model ----
export interface CustomAsset {
  id: string;
  src: string;
  name?: string;
  /**
   * Needed to decide *what kind of component* to create on drop. Without it every
   * asset became an `image` — see `dragAssetStart`.
   */
  mimeType?: string;
  /**
   * `media.kind`. Distinguishes an animation from a photo, which `mimeType`
   * cannot: a Lottie is stored as `application/json`, and JSON says nothing
   * about what the JSON is.
   */
  kind?: string;
  /** An animation's still frame, carried onto the block it becomes. */
  posterSrc?: string;
  [key: string]: unknown;
}

export type AssetState = {
  /**
   * Start dragging an external asset into the canvas (JIT-registers it as
   * a throwaway block under the hood, so no BlockManager bloat).
   */
  dragAssetStart: (asset: CustomAsset, ev?: Event) => void;
  /**
   * Finalize/cancel the current drag.
   */
  dragStop: (cancel?: boolean) => void;
  /**
   * True once the block-drag bridge is ready (i.e. after `block:custom` has
   * fired at least once). Useful to disable drag handles until then.
   */
  ready: boolean;
};

export interface AssetProviderProps {
  children: (props: AssetState) => ReactElement<any> | null;
}

const initialState: AssetState = {
  dragAssetStart: noop,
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

// GrapesJS aliases the block manager as `.Blocks`, but older/some builds
// only expose `.BlockManager`. Resolve whichever is present at call time.
function getBlockManager(editor: Editor): Editor["Blocks"] | undefined {
  return (editor as any).Blocks ?? (editor as any).BlockManager;
}

export const AssetProvider = function ({
  children,
}: AssetProviderProps): JSX.Element {
  const editor = useEditor() as Editor | undefined;
  const [state, setState] = useState<AssetState>(initialState);

  // holds the drag bridge from the Blocks custom event — never exposed to children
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
        console.error(
          "[AssetProvider] BlockManager not found on editor instance (checked .Blocks and .BlockManager)"
        );
        return;
      }

      const dragAssetStart: AssetState["dragAssetStart"] = (asset, ev) => {
        if (!blocksApiRef.current) return;

        // What an asset *becomes* on drop, decided by kind. This used to be
        // unconditional `image`, so dragging an audio file onto the canvas
        // created an `image` component pointing at an `.mp3` — a permanently
        // broken image with no way back except deleting the node.
        const isAnimation = asset.kind === "animation";

        // Refusing the rest is the honest behaviour rather than a fallback,
        // because there is no standalone audio or video component to fall back
        // *to*: background music is a child of the Cover block
        // (`cover-block.tsx`), and the way to point it at a file is to select
        // that layer and *click* an asset, which `applyToSelection` in the
        // sidebar handles.
        //
        // That instruction used to be a lie. The sidebar's click-to-apply was
        // gated on `is("image")` and the audio node had no component type at
        // all, so following this toast did nothing at all. Both halves are fixed
        // — the node is a real `video` component and the sidebar asks it what it
        // accepts — so the sentence is now true.
        if (!isAnimation && asset.mimeType && !asset.mimeType.startsWith("image/")) {
          toast.info(
            "Only images and animations can be dropped onto the canvas. To set audio or video, select the layer that plays it and click the file instead.",
          );
          return;
        }

        const tempId = `__jit-asset-${asset.id}-${Date.now()}`;
        tempBlockIdRef.current = tempId;

        // Component JSON, never an HTML string — GrapesJS would re-parse a
        // string through `DOMParser`, which does not exist in the headless
        // render (ADR 0007).
        const content = isAnimation
          ? { type: LOTTIE_TYPE, src: asset.src, poster: asset.posterSrc ?? "" }
          : { type: "image", src: asset.src };

        const block = Blocks.add(tempId, {
          label: asset.name || (isAnimation ? "Animation" : "Image"),
          content,
          category: JIT_CATEGORY_ID,
        });

        blocksApiRef.current.dragStart(block, ev);
      };

      const dragStop: AssetState["dragStop"] = (cancel) => {
        blocksApiRef.current?.dragStop(cancel);
        clearTempBlock();
      };

      const onBlocksCustom = (payload: BlocksCustomEvent) => {
        const { dragStart, dragStop: rawStop } = payload;
        blocksApiRef.current = { dragStart, dragStop: rawStop };
        setState({ dragAssetStart, dragStop, ready: true });
      };

      // covers Esc / drop-outside-canvas cancels too, not just successful drops
      const onNativeDragStop = () => clearTempBlock();

      editor.on(Blocks.events.custom, onBlocksCustom as any);
      editor.on("block:drag:stop", onNativeDragStop);
      (Blocks as any).__trgCustom();

      cleanup = () => {
        editor.off(Blocks.events.custom, onBlocksCustom as any);
        editor.off("block:drag:stop", onNativeDragStop);
      };
    };

    // If Blocks is already available, run immediately; otherwise wait for `load`.
    if (getBlockManager(editor)) {
      setup();
    } else {
      editor.on("load", setup);
    }

    return () => {
      editor.off("load", setup);
      cleanup?.();
    };
  }, [editor, clearTempBlock]);

  useEffect(() => {
    if (!editor) return;
    editor.Config.blockManager = { ...editor.Config.blockManager, custom: true };
  }, [editor]);

  return editor ? (isFunction(children) ? children(state)! : <></>) : <></>;
};

export default AssetProvider;
