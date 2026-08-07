"use client";

import { FC, useState } from "react";
import Link from "next/link";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  ScanEyeIcon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import { Separator } from "@repo/ui/components/ui/separator";
import { useOrigin } from "@/components/hooks/use-hostname";
import type { RecordStatus } from "./record-status";

type PublishCardProps = {
  status: RecordStatus;
  /** Custom endpoint that owns the publish flag, e.g. `/invitations/publish/12`. */
  publishUrl: string;
  /** Public path for the record, e.g. `/i/my-wedding`. */
  publicPath: string;
  previewPath: string;
  /** Human label used in toasts and copy, e.g. "invitation". */
  label: string;
  /**
   * Shown in the confirmation popover before going live. Publishing a template
   * lists it in the customer catalog, which is a bigger step than it looks.
   */
  publishWarning?: string;
  onChanged?: () => void;
  /** Rendered under the actions — the template page puts its visibility select here. */
  children?: React.ReactNode;
};

/**
 * See whether a record is live, and change it — without opening the editor.
 *
 * The flip goes through a dedicated endpoint rather than a field on the save
 * payload, so publishing never round-trips the GrapesJS project and a save can
 * never change publish state as a side effect.
 */
export const PublishCard: FC<PublishCardProps> = ({
  status,
  publishUrl,
  publicPath,
  previewPath,
  label,
  publishWarning,
  onChanged,
  children,
}) => {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { mutateAsync, mutation } = useCustomMutation();

  const publicUrl = `${origin}${publicPath}`;

  const setPublished = async (published: boolean) => {
    try {
      await mutateAsync({
        method: "patch",
        url: publishUrl,
        values: { published },
      });
      toast.success(published ? `${label} is live` : `${label} unpublished`, {
        richColors: true,
        description: published
          ? "Anyone with the link can open it now."
          : "The public link now returns 404.",
      });
      onChanged?.();
    } catch {
      toast.error(
        published ? `Could not publish ${label}` : `Could not unpublish ${label}`,
        { richColors: true, description: "Nothing was changed. Please try again." },
      );
    } finally {
      setConfirmOpen(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link", { richColors: true });
    }
  };

  return (
    <Card>
      <CardHeader className="gap-1">
        <CardTitle className="flex items-center justify-between gap-2">
          <span>Status</span>
          <Badge variant={status.variant}>{status.label}</Badge>
        </CardTitle>
        <p className="text-xs text-muted-foreground">{status.description}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {status.live ? (
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => setPublished(false)}
          >
            {mutation.isPending ? "Working..." : "Unpublish"}
          </Button>
        ) : publishWarning ? (
          <Popover open={confirmOpen} onOpenChange={setConfirmOpen}>
            <PopoverTrigger asChild>
              <Button disabled={mutation.isPending}>
                <GlobeIcon />
                {mutation.isPending ? "Working..." : "Publish"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="flex flex-col gap-3" align="end">
              <p className="text-sm">{publishWarning}</p>
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={mutation.isPending}
                  onClick={() => setPublished(true)}
                >
                  Publish
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <Button disabled={mutation.isPending} onClick={() => setPublished(true)}>
            <GlobeIcon />
            {mutation.isPending ? "Working..." : "Publish"}
          </Button>
        )}

        {children}

        <Separator />

        <div className="flex flex-col gap-2">
          {/* The link is worth showing even while private: it is what the user
              will share, and seeing it early makes the slug feel real. */}
          <p className="truncate text-xs text-muted-foreground" title={publicUrl}>
            {publicUrl}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={copyLink}>
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={previewPath} target="_blank">
                <ScanEyeIcon />
                Preview
              </Link>
            </Button>
            {status.live && (
              <Button size="sm" variant="outline" asChild>
                <Link href={publicPath} target="_blank">
                  <ArrowUpRightIcon />
                  View live
                </Link>
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
