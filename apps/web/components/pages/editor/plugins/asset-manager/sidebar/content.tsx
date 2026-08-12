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
            // Threaded through so `dragAssetStart` can refuse a non-image rather
            // than turning it into a broken `image` component.
            mimeType: asset.mimeType ?? undefined,
          },
          event.nativeEvent,
        )
      }
      onDragEnd={() => dragStop()}
    />
  );
};
