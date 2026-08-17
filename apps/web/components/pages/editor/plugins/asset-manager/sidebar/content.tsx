import { useEditor } from "@grapesjs/react";
import { FC } from "react";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";
import { AssetState } from "../asset-provider";

/**
 * The always-visible assets panel.
 *
 * Unlike the picker dialog, this surface is not opened *by* anything, so there
 * is no caller callback to hand a selection to. Clicking applies the asset to
 * the selected image; dragging drops a new image component onto the canvas via
 * the block bridge in `asset-provider.tsx`.
 */
export const AssetManagerSidebarContent: FC<AssetState> = ({
  ready,
  dragAssetStart,
  dragStop,
}) => {
  const editor = useEditor();

  const applyToSelection = (asset: Media) => {
    const selected = editor.getSelected();
    if (selected && selected.is("image")) {
      selected.addAttributes({ src: asset.url });
    }
  };

  return (
    <AssetBrowser
      className="h-full"
      columns={2}
      variant="compact"
      onSelect={applyToSelection}
      draggable={ready}
      onDragStart={(asset, event) =>
        dragAssetStart(
          {
            id: String(asset.id),
            src: asset.url as string,
            name: asset.alt || (asset.filename as string),
            // Threaded through so `dragAssetStart` can pick the right component
            // type — or refuse — rather than turning everything into an `image`.
            mimeType: asset.mimeType ?? undefined,
            kind: asset.kind ?? undefined,
            // An animation's still. Dropping one without it would put a block on
            // the canvas whose no-JavaScript rendering is an empty box.
            posterSrc:
              asset.kind === "animation" && asset.posterAsset && typeof asset.posterAsset !== "number"
                ? (asset.posterAsset.url ?? undefined)
                : undefined,
          },
          event.nativeEvent,
        )
      }
      onDragEnd={() => dragStop()}
    />
  );
};
