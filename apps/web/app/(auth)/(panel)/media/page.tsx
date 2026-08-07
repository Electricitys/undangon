"use client";

import { toast } from "sonner";
import { ListView, ListViewHeader } from "@/components/refine-ui/views/list-view";
import { AssetBrowser } from "@/components/asset-library/asset-browser";

/**
 * The asset library.
 *
 * Same component the editor uses — the panel just gets more room, so it renders
 * a wider grid. Assets are scoped by tab: your own uploads (personal space),
 * the active team's shared files, and the platform library.
 */
export default function MediaLibraryPage() {
  return (
    <ListView className="min-h-0 h-full">
      <ListViewHeader title="Assets" canCreate={false} />
      <div className="px-11 pb-8 min-h-0 grow flex flex-col">
        <AssetBrowser
          columns={5}
          variant="card"
          selectLabel="Copy URL"
          onSelect={(asset) => {
            if (!asset.url) return;
            navigator.clipboard
              ?.writeText(new URL(asset.url, window.location.origin).toString())
              .then(() => toast.success("Asset URL copied"))
              .catch(() => toast.error("Could not copy the URL"));
          }}
          gridClassName="min-h-[24rem]"
        />
      </div>
    </ListView>
  );
}
