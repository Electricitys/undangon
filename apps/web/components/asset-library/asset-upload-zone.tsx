"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dropzone,
  DropzoneContent,
  DropzoneEmptyState,
} from "@repo/ui/components/ui/shadcn-io/dropzone";
import { cn } from "@repo/ui/lib/utils";
import { ASSET_ACCEPT } from "./types";

export type AssetUploadZoneProps = {
  upload: (file: File) => Promise<unknown>;
  disabled?: boolean;
  className?: string;
  /** Shown instead of the default caption, e.g. which space files land in. */
  hint?: string;
};

/** 8 MB. Payload has no server-side limit configured, so this is a courtesy guard. */
const MAX_SIZE = 8 * 1024 * 1024;

/**
 * Upload target for every asset surface. Uses the shared `Dropzone` from
 * `packages/ui` rather than another bare `useDropzone` call, so accept/size
 * rejection messages are consistent with the rest of the app.
 */
export const AssetUploadZone = ({
  upload,
  disabled,
  className,
  hint,
}: AssetUploadZoneProps) => {
  const [busy, setBusy] = useState(false);

  const handleDrop = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      // Sequential, not Promise.all: each upload is a multipart request and the
      // API generates three derivative sizes per image.
      for (const file of files) await upload(file);
      toast.success(files.length > 1 ? `${files.length} assets uploaded` : "Asset uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dropzone
      accept={ASSET_ACCEPT}
      maxFiles={10}
      maxSize={MAX_SIZE}
      disabled={disabled || busy}
      className={cn("p-4", className)}
      onDrop={handleDrop}
      onError={(error) => toast.error(error.message)}
    >
      <DropzoneEmptyState>
        <div className="flex flex-col items-center justify-center text-center">
          <p className="font-medium text-sm">
            {busy ? "Uploading…" : "Drag and drop, or click to upload"}
          </p>
          <p className="text-muted-foreground text-xs">
            {hint ?? "Images and audio, up to 8 MB each"}
          </p>
        </div>
      </DropzoneEmptyState>
      <DropzoneContent />
    </Dropzone>
  );
};
