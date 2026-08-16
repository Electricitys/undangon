"use client";

import { FC, ReactNode, useState } from "react";
import { ImagePlusIcon, XIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";
import { mediaPath } from "@/components/utils/preview-image";

type CoverImageFieldProps = {
  /**
   * The chosen cover. Must be **populated** (query at `depth: 1`) for the image
   * to render — a bare id says a cover exists but carries no URL.
   */
  cover: Media | number | null | undefined;
  /** The editor's canvas snapshot, shown when no cover has been chosen. */
  thumbnail: { url?: string | null; thumbnailURL?: string | null } | number | null | undefined;
  /**
   * Receives the whole chosen `Media`, or null to fall back to the snapshot.
   *
   * The whole record rather than its id, because the caller needs both halves:
   * `media.id` is what `coverAsset` stores, and `media.url` is what keeps the
   * preview from blanking between the click and the next refetch.
   */
  onChange: (media: Media | null) => void;
  alt: string;
  /** Panel pages talk to an API that may be on another host. */
  origin: string;
  ratio?: number;
  disabled?: boolean;
  /** What this preview stands for, when there is nothing to show yet. */
  emptyHint?: string;
  /** Rendered below the image — e.g. an "Open in editor" button. */
  children?: ReactNode;
};

/**
 * The preview picture, and the control that overrides it.
 *
 * Two images can stand for one record: `thumbnailAsset`, which the editor
 * screenshots on every save, and `coverAsset`, which a person chooses. This
 * shows whichever wins (`utils/preview-image.ts` owns that rule — cover first)
 * and says which one it is, because "why is my upload not showing" is otherwise
 * unanswerable from the screen.
 *
 * **The caller persists `media.id`, never `media.url`.** That is the difference
 * from `form-input/asset-picker.tsx`, which looks almost identical and stores a
 * URL: content-field values get written straight into an `img src` by the
 * headless renderer, whereas `coverAsset` is a Payload upload relationship and
 * wants an id. The two are not merge-able; only one can be right per field.
 */
export const CoverImageField: FC<CoverImageFieldProps> = ({
  cover,
  thumbnail,
  onChange,
  alt,
  origin,
  ratio = 4 / 3,
  disabled,
  emptyHint,
  children,
}) => {
  const [open, setOpen] = useState(false);

  const coverPath = mediaPath(cover);
  const path = coverPath ?? mediaPath(thumbnail);
  const src = path ? `${origin}${path}` : null;
  // An unpopulated relationship is still a cover — it just cannot be drawn. Ask
  // the id, not the URL, or the Remove button vanishes at low `depth`.
  const hasCover = cover != null;

  return (
    <div className="flex flex-col gap-3">
      <AspectRatio
        ratio={ratio}
        className="bg-muted relative overflow-hidden rounded-xl border"
      >
        {src ? (
          // Media lives on the API origin, which is not in the Next image
          // allowlist — a plain `img` avoids a config change for a preview.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={alt}
            className="size-full object-contain"
            style={{ backgroundImage: "var(--srg-bg-checker)" }}
          />
        ) : (
          <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-sm">
            <ImagePlusIcon className="size-6" />
            {emptyHint ?? "No preview yet."}
          </div>
        )}
      </AspectRatio>

      <p className="text-muted-foreground text-xs">
        {hasCover
          ? "Your chosen cover. It replaces the automatic snapshot everywhere."
          : src
            ? "Taken automatically from the editor. Choose a cover to override it."
            : "No image yet."}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          <ImagePlusIcon />
          {hasCover ? "Change cover" : "Choose cover"}
        </Button>

        {hasCover && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            <XIcon />
            Remove
          </Button>
        )}

        {children}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Choose a cover image</DialogTitle>
            <DialogDescription>
              Your uploads, your team&apos;s shared files, and the platform
              library.
            </DialogDescription>
          </DialogHeader>
          <AssetBrowser
            columns={4}
            variant="card"
            selectLabel="Use this"
            gridClassName="h-[55vh]"
            onSelect={(media) => {
              onChange(media);
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};
