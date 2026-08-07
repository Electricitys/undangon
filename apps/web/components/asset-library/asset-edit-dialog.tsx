"use client";

import { useEffect, useState, type FC } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import type { Media } from "@/components/providers/payload-types";
import { ASSET_KIND_LABELS, ASSET_KINDS, type MediaKind } from "./types";

export type AssetEditDialogProps = {
  asset: Media | null;
  onClose: () => void;
  onSave: (id: number, values: { alt: string; kind: MediaKind }) => Promise<void>;
  /** Kind only matters for the platform library, where it drives the filters. */
  showKind?: boolean;
};

/**
 * Rename / re-file a single asset.
 *
 * `alt` is required by the collection and doubles as the display name across
 * every surface, so this is also the only place a user can fix a filename-derived
 * label — the old `/media/edit/[id]` page did that, and it was removed because
 * the rest of it was a broken copy of the template form.
 */
export const AssetEditDialog: FC<AssetEditDialogProps> = ({
  asset,
  onClose,
  onSave,
  showKind = false,
}) => {
  const [alt, setAlt] = useState("");
  const [kind, setKind] = useState<MediaKind>("photo");
  const [saving, setSaving] = useState(false);

  // Re-seed the form whenever a different asset is opened; the dialog is kept
  // mounted so it can animate out.
  useEffect(() => {
    if (!asset) return;
    setAlt(asset.alt ?? "");
    setKind((asset.kind as MediaKind) ?? "photo");
  }, [asset]);

  const handleSave = async () => {
    if (!asset) return;
    if (!alt.trim()) {
      toast.error("A name is required.");
      return;
    }
    setSaving(true);
    try {
      await onSave(asset.id, { alt: alt.trim(), kind });
      toast.success("Asset updated");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the asset");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(asset)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit asset</DialogTitle>
          <DialogDescription>
            The name is what search matches on and what every picker shows.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="asset-alt">Name</Label>
            <Input
              id="asset-alt"
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              placeholder="Floral divider"
            />
          </div>

          {showKind && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="asset-kind">Kind</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as MediaKind)}>
                <SelectTrigger id="asset-kind" className="w-full">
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
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
