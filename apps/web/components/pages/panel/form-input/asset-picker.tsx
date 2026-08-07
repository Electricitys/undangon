"use client";

import { FC, useState } from "react";
import { ImageIcon, XIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/ui/dialog";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";

/**
 * Picks an image through the shared asset library — uploads, the team's shared
 * files, and the platform library — instead of a flat dropdown of URLs.
 *
 * Same composition as the editor's picker dialog
 * (`components/pages/editor/plugins/asset-manager/drawer`), so the panel and the
 * editor offer the customer the same library, with upload included. The stored
 * value is still the URL: content-field values are written straight into an
 * `img src` by the headless renderer, which cannot resolve a Payload
 * relationship.
 */
export const AssetPicker: FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}> = ({ value, onChange, placeholder, disabled }) => {
  const [open, setOpen] = useState(false);

  const handleSelect = (media: Media) => {
    onChange(media.url ?? "");
    setOpen(false);
  };

  return (
    <div className="flex items-center gap-2">
      <div className="bg-muted relative size-16 shrink-0 overflow-hidden rounded-md border">
        {value ? (
          // Media lives on the API origin, which is not in the Next image
          // allowlist — plain `img` avoids a config change for a 64px preview.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Selected" className="size-full object-cover" />
        ) : (
          <div className="text-muted-foreground flex size-full items-center justify-center">
            <ImageIcon className="size-5" />
          </div>
        )}
      </div>

      <div className="flex min-w-0 grow flex-col items-start gap-1">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={disabled}>
              {value ? "Change image" : (placeholder ?? "Choose an image")}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Choose an image</DialogTitle>
              <DialogDescription>
                Your uploads, your team&apos;s shared files, and the platform
                library.
              </DialogDescription>
            </DialogHeader>
            <AssetBrowser
              columns={4}
              variant="card"
              onSelect={handleSelect}
              selectLabel="Use this"
              gridClassName="h-[55vh]"
            />
          </DialogContent>
        </Dialog>

        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange("")}
          >
            <XIcon className="size-3" />
            Clear
          </Button>
        )}
      </div>
    </div>
  );
};
