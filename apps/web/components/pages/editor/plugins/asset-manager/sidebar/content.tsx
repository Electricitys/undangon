import { useEditor } from "@grapesjs/react";
import { FC } from "react";
import { toast } from "sonner";
import {
  applyAssetSrc,
  assetTypesFor,
  hasBoundSrc,
} from "@repo/editor/plugins/VideoEmbed";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";
import { AssetState } from "../asset-provider";

/**
 * The always-visible assets panel.
 *
 * Unlike the picker dialog, this surface is not opened *by* anything, so there
 * is no caller callback to hand a selection to. Clicking applies the asset to
 * the selected component; dragging drops a new image component onto the canvas
 * via the block bridge in `asset-provider.tsx`.
 */
export const AssetManagerSidebarContent: FC<AssetState> = ({
  ready,
  dragAssetStart,
  dragStop,
}) => {
  const editor = useEditor();

  /**
   * Click-to-apply, and the two things it used to get wrong.
   *
   * It was gated on `is("image")`, so the cover's background-music node — the
   * one `asset-provider.tsx` tells the user to select and click a file on — was
   * silently ignored. `assetTypesFor` asks the component what it accepts
   * instead, which covers images and self-hosted audio/video with one rule and
   * grows with the component rather than with this file.
   *
   * And it failed *silently*: nothing selected, or a selection that cannot hold
   * a file, produced no write and no message, which is indistinguishable from a
   * broken panel. Every path now says something.
   */
  const applyToSelection = (asset: Media) => {
    const selected = editor.getSelected();
    if (!selected) {
      toast.info("Select a layer on the canvas first, then click a file.");
      return;
    }

    // Asked separately from `assetTypesFor`, which folds both refusals into
    // `undefined`, because the two need different sentences: one is "wrong
    // layer", the other is "right layer, but its source comes from a field".
    if (hasBoundSrc(selected)) {
      toast.info(
        "This layer's source is bound to a field. Clear the binding first to pick a file.",
      );
      return;
    }

    const accepted = assetTypesFor(selected);
    if (!accepted) {
      toast.info(
        `“${selected.getName?.() ?? "This layer"}” cannot hold a file. Select an image, or the cover's audio layer.`,
      );
      return;
    }

    // `kind` is the only field that distinguishes an animation from a photo — a
    // Lottie is stored as `application/json`, and JSON says nothing about what
    // the JSON is — so it is checked before the mime type.
    const kind = asset.kind ?? undefined;
    const mime = asset.mimeType ?? "";
    const matches = accepted.some((type) =>
      type === "animation" ? kind === "animation" : mime.startsWith(`${type}/`),
    );

    if (!matches) {
      toast.info(
        `That file does not fit this layer. It accepts ${accepted.join(" or ")}.`,
      );
      return;
    }

    applyAssetSrc(selected, asset.url as string);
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
