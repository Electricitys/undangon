"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { cn } from "@repo/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import type { Media } from "@/components/providers/payload-types";
import { useSpace } from "@/components/providers/space-provider";
import { AssetEditDialog } from "./asset-edit-dialog";
import { AssetGrid } from "./asset-grid";
import { AssetUploadZone } from "./asset-upload-zone";
import { useAssetLibrary } from "./use-asset-library";
import {
  ASSET_KIND_LABELS,
  ASSET_KINDS,
  ASSET_TAB_LABELS,
  type AssetTab,
  type MediaKind,
} from "./types";

export type AssetBrowserProps = {
  columns: number;
  variant?: "compact" | "card";
  /** Invoked when a user picks an asset. */
  onSelect?: (asset: Media) => void;
  selectLabel?: string;
  /** Sidebar drag-to-canvas support; ignored by the dialog and panel surfaces. */
  draggable?: boolean;
  onDragStart?: (asset: Media, event: React.DragEvent) => void;
  onDragEnd?: () => void;
  /**
   * Restricts the browser to one `media.kind`, for a picker that can only
   * accept that kind — today the Lottie block asking for an animation.
   *
   * It also pins the tab to *Library*, which is not an extra opinion: `kind` is
   * only a filter on the platform collection (`useAssetLibrary`'s `filters`),
   * and animations are platform-scope only, so any other tab would show a list
   * that is empty for a reason the user cannot see.
   */
  lockKind?: MediaKind | null;
  /**
   * Narrows the browser to a set of `media.kind`s **without** touching the tabs
   * — which is the difference from `lockKind` above, and the reason both exist.
   *
   * `lockKind` pins the view to *Library*, because an animation is platform-scope
   * only and any other tab would be empty for a reason the user cannot see. That
   * is exactly wrong for audio and video: those are a customer's own uploads, so
   * they live in *Uploads* and *Team* and almost never in the library. Narrowing
   * had to be separable from pinning before an audio picker could work at all.
   */
  allowedKinds?: MediaKind[] | null;
  showUpload?: boolean;
  showSearch?: boolean;
  className?: string;
  gridClassName?: string;
  toolbar?: ReactNode;
};

const ALL_KINDS = "__all__";

/**
 * Tabs + filters + grid + upload — the whole asset library, composed once and
 * shared by the editor sidebar, the editor picker dialog, and `/media`.
 *
 * The three tabs are views over `team` and `scope`, not a stored field:
 * *Uploads* is the user's personal team, *Team* is the active shared space, and
 * *Library* is the admin-curated platform collection. The Team tab is hidden
 * when the active space *is* the personal one, since it would duplicate Uploads.
 */
export const AssetBrowser = ({
  columns,
  variant = "card",
  onSelect,
  selectLabel,
  draggable,
  onDragStart,
  onDragEnd,
  lockKind,
  allowedKinds,
  showUpload = true,
  showSearch = true,
  className,
  gridClassName,
  toolbar,
}: AssetBrowserProps) => {
  const { activeTeam, personalTeam } = useSpace();
  const isSharedSpace = Boolean(
    activeTeam && personalTeam && activeTeam.id !== personalTeam.id,
  );

  const [tab, setTab] = useState<AssetTab>("uploads");
  const [kind, setKind] = useState<MediaKind | null>(null);
  const [search, setSearch] = useState("");
  /** Kind stamped on library uploads. Separate from the filter on purpose. */
  const [publishKind, setPublishKind] = useState<MediaKind>("photo");
  const [editing, setEditing] = useState<Media | null>(null);

  const tabs = useMemo<AssetTab[]>(
    () =>
      lockKind
        ? ["library"]
        : isSharedSpace
          ? ["uploads", "team", "library"]
          : ["uploads", "library"],
    [isSharedSpace, lockKind],
  );

  // Switching back to a personal space while the Team tab is open would leave a
  // selected tab that no longer has a trigger.
  const activeTab = tabs.includes(tab) ? tab : tabs[0]!;
  const isLibrary = activeTab === "library";

  const { assets, pagination, upload, update, remove, canManage, isAdmin } =
    useAssetLibrary({
      tab: activeTab,
      kind: lockKind ?? kind,
      allowedKinds,
      search,
      uploadKind: lockKind ?? publishKind,
    });

  const handleDelete = async (asset: Media) => {
    if (!window.confirm(`Delete "${asset.alt}"? This cannot be undone.`)) return;
    await remove(asset.id);
  };

  const uploadHint = isLibrary
    ? `Published to the platform library as ${ASSET_KIND_LABELS[publishKind]} — visible to everyone`
    : activeTab === "team" && activeTeam
      ? `Uploads go to ${activeTeam.name} — everyone in the team can use them`
      : "Private to you. Images and audio, up to 8 MB each";

  return (
    <div className={cn("flex flex-col min-h-0 gap-2", className)}>
      <Tabs value={activeTab} onValueChange={(value) => setTab(value as AssetTab)}>
        <TabsList className="w-full">
          {tabs.map((value) => (
            <TabsTrigger key={value} value={value} className="grow">
              {value === "team" && activeTeam ? activeTeam.name : ASSET_TAB_LABELS[value]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {(showSearch || isLibrary || toolbar) && (
        <div className="flex items-center gap-2 px-2">
          {showSearch && (
            <div className="relative grow">
              <SearchIcon className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                className="pl-7 h-8"
                placeholder="Search assets"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          )}
          {/* A locked picker already answers "which kind", so the filter would
              only ever let a user choose a set the caller cannot accept. */}
          {isLibrary && !lockKind && !allowedKinds?.length && (
            <Select
              value={kind ?? ALL_KINDS}
              onValueChange={(value) =>
                setKind(value === ALL_KINDS ? null : (value as MediaKind))
              }
            >
              <SelectTrigger className="h-8 w-[140px]" size="sm">
                <SelectValue placeholder="All kinds" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_KINDS}>All kinds</SelectItem>
                {ASSET_KINDS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {ASSET_KIND_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {toolbar}
        </div>
      )}

      {showUpload && canManage && (
        <div className="flex flex-col gap-2 px-2">
          {/* Curating the platform library is an admin-only write, so say so
              plainly and make the kind an explicit choice rather than inheriting
              it from whatever filter happens to be selected. */}
          {isLibrary && isAdmin && !lockKind && (
            <div className="flex items-center gap-2">
              <Badge variant="secondary">Admin</Badge>
              <Label htmlFor="publish-kind" className="text-xs text-muted-foreground">
                Publish as
              </Label>
              <Select
                value={publishKind}
                onValueChange={(value) => setPublishKind(value as MediaKind)}
              >
                <SelectTrigger id="publish-kind" className="h-8 w-[140px]" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSET_KINDS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {ASSET_KIND_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <AssetUploadZone upload={upload} hint={uploadHint} />
        </div>
      )}

      <AssetGrid
        className={cn("min-h-0 grow", gridClassName)}
        assets={assets}
        columns={columns}
        variant={variant}
        pagination={pagination}
        onSelect={onSelect}
        onDelete={canManage ? handleDelete : undefined}
        onEdit={canManage && variant === "card" ? setEditing : undefined}
        selectLabel={selectLabel}
        draggable={draggable}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      />

      <AssetEditDialog
        asset={editing}
        onClose={() => setEditing(null)}
        onSave={(id, values) => update(id, values)}
        showKind={isLibrary}
      />
    </div>
  );
};
