"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dropzone,
  DropzoneContent,
  DropzoneEmptyState,
} from "@repo/ui/components/ui/shadcn-io/dropzone";
import { cn, renderBytes } from "@repo/ui/lib/utils";
import {
  MAX_AUDIO_BYTES,
  MAX_INPUT_BYTES,
} from "@/components/utils/compress-image";
import type { UploadOptions } from "./use-asset-library";
import { ASSET_ACCEPT } from "./types";

export type AssetUploadZoneProps = {
  upload: (file: File, opts?: UploadOptions) => Promise<unknown>;
  disabled?: boolean;
  className?: string;
  /** Shown instead of the default caption, e.g. which space files land in. */
  hint?: string;
};

type Status =
  | { kind: "idle" }
  | { kind: "compressing" }
  | { kind: "poster" }
  | { kind: "uploading"; at: number; of: number };

/**
 * Upload target for every asset surface. Uses the shared `Dropzone` from
 * `packages/ui` rather than another bare `useDropzone` call, so accept/size
 * rejection messages are consistent with the rest of the app.
 *
 * ## Three limits, not one
 *
 * There used to be a single 8 MB `maxSize`, and because `Dropzone` short-circuits
 * to `onError` the moment `fileRejections.length > 0`, it rejected a 12 MB phone
 * photo **before** `handleDrop` ever ran — turning away exactly the files that most
 * need compressing.
 *
 * So the input ceiling is now 25 MB (a 48 MP phone JPEG, with headroom, while still
 * refusing a video), audio keeps its own 8 MB limit because audio is never
 * compressed, and the 8 MB stored ceiling is enforced on the **compressed** result
 * inside `upload()`. The net effect is that an 18 MB photo becomes acceptable
 * rather than being refused, while a genuinely uncompressible 20 MB scan is still
 * refused — with a message that names the real reason.
 */
export const AssetUploadZone = ({
  upload,
  disabled,
  className,
  hint,
}: AssetUploadZoneProps) => {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const handleDrop = async (files: File[]) => {
    if (!files.length) return;
    setStatus({ kind: "compressing" });

    let savedFrom = 0;
    let savedTo = 0;

    try {
      // Sequential, not Promise.all: each upload is a multipart request, the API
      // generates three derivative sizes per image, and compression decodes a
      // bitmap — one at a time is what keeps peak memory bounded on a mid-range
      // phone. Do not "optimise" this into a parallel map.
      for (const [index, file] of files.entries()) {
        // `maxSize` is a single number, but images and audio have different
        // economics: raising the shared limit to 25 MB would silently triple what
        // an audio upload may be, and audio is never compressed.
        if (file.type.startsWith("audio/") && file.size > MAX_AUDIO_BYTES) {
          throw new Error(
            `${file.name} is ${renderBytes(file.size)} — audio is not compressed, ` +
              `so the limit is ${renderBytes(MAX_AUDIO_BYTES)}.`,
          );
        }

        await upload(file, {
          onStage: (stage) =>
            setStatus(
              stage === "compressing"
                ? { kind: "compressing" }
                : stage === "poster"
                  ? { kind: "poster" }
                  : { kind: "uploading", at: index + 1, of: files.length },
            ),
          onCompressed: (result) => {
            savedFrom += result.originalBytes;
            savedTo += result.bytes;
          },
        });
      }

      const base =
        files.length > 1 ? `${files.length} assets uploaded` : "Asset uploaded";
      // Appended only when something was actually compressed — a bail-out is a
      // correct outcome, and drawing attention to it would train people to
      // distrust the feature.
      const savings =
        savedFrom > savedTo
          ? ` · ${renderBytes(savedFrom)} → ${renderBytes(savedTo)}`
          : "";
      toast.success(`${base}${savings}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setStatus({ kind: "idle" });
    }
  };

  const label =
    status.kind === "compressing"
      ? "Optimising image…"
      : status.kind === "poster"
        ? // An animation's still frame, rendered in this browser after the upload
          // — see `capture-lottie-poster.ts`. Named rather than folded into
          // "Uploading…" because it is the slow step and silence reads as a hang.
          "Capturing a still…"
        : status.kind === "uploading"
          ? status.of > 1
            ? `Uploading ${status.at} of ${status.of}…`
            : "Uploading…"
          : "Drag and drop, or click to upload";

  return (
    <Dropzone
      accept={ASSET_ACCEPT}
      maxFiles={10}
      maxSize={MAX_INPUT_BYTES}
      disabled={disabled || status.kind !== "idle"}
      className={cn("p-4", className)}
      onDrop={handleDrop}
      onError={(error) => toast.error(error.message)}
    >
      <DropzoneEmptyState>
        <div className="flex flex-col items-center justify-center text-center">
          <p className="font-medium text-sm">{label}</p>
          <p className="text-muted-foreground text-xs">
            {/*
             * Whole megabytes rather than `renderBytes`, which is tuned for actual
             * file sizes and would render this static copy as "25.00MB". Still
             * derived from the constants so the copy cannot drift from the guard.
             */}
            {/*
             * Animations carry no number here on purpose. Their limit applies to
             * the *normalised* document — a `.lottie` is unpacked and its images
             * inlined server-side — so a figure quoted against the dropped file
             * would be wrong in both directions. `parseLottieUpload` refuses with
             * the real size and the real limit when it matters.
             */}
            {hint ??
              `Images up to ${MAX_INPUT_BYTES / 1024 / 1024} MB (optimised automatically) · audio up to ${MAX_AUDIO_BYTES / 1024 / 1024} MB · Lottie animations (.lottie, .json)`}
          </p>
        </div>
      </DropzoneEmptyState>
      <DropzoneContent />
    </Dropzone>
  );
};
