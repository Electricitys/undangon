"use client";

import { useState } from "react";
import Link from "next/link";
import { useCustomMutation, useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import { ExternalLinkIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import type { Media, Template } from "@/components/providers/payload-types";
import { formatPrice, templateCategoryLabel } from "@/components/constants";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";
import { useOrigin } from "@/components/hooks/use-hostname";

dayjs.extend(relativeTime);

const TABS = [
  { label: "In review", value: "pending" },
  { label: "Live", value: "listed" },
  { label: "Rejected", value: "rejected" },
  { label: "Taken down", value: "delisted" },
];

/**
 * The listing review queue.
 *
 * A human gate on the marketplace, which is the point of `listing.status` existing
 * at all: `visibility: public` is self-service, but appearing in a shop that takes
 * money is not. The reviewer needs to *see* the template, so each row carries its
 * preview and a link to the live render rather than making them go and find it.
 *
 * Rejecting requires a note. That is enforced here rather than in the endpoint
 * because it is a courtesy rather than a data rule — but a rejection with no reason
 * just produces a resubmission of the same thing.
 */
export default function AdminMarketplacePage() {
  useDocumentTitle("Marketplace review · Admin");

  const origin = useOrigin();
  const [status, setStatus] = useState("pending");
  const [rejecting, setRejecting] = useState<Template | null>(null);
  const [note, setNote] = useState("");

  const {
    result,
    query: { isFetched, refetch },
  } = useList<Template>({
    resource: "templates",
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: [{ field: "listing.status", operator: "eq", value: status }],
    meta: {
      select: {
        title: true,
        description: true,
        category: true,
        slug: true,
        visibility: true,
        thumbnailAsset: true,
        listing: true,
        team: true,
      },
      depth: 1,
    },
  });

  const { mutateAsync: patch, mutation } = useCustomMutation();

  const decide = async (
    template: Template,
    values: Record<string, unknown>,
    success: string,
  ) => {
    try {
      await patch({
        method: "patch",
        url: `/templates/listing/${template.id}`,
        values,
        successNotification: false,
        errorNotification: false,
      });
      toast.success(success);
      setRejecting(null);
      setNote("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update that listing.");
    }
  };

  const templates = result?.data ?? [];

  return (
    <ListView>
      <ListViewHeader title="Marketplace review" />

      <div className="px-11 pb-4 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <Button
            key={tab.value}
            size="sm"
            variant={status === tab.value ? "default" : "outline"}
            onClick={() => setStatus(tab.value)}
          >
            {tab.label}
          </Button>
        ))}
        <div className="grow" />
        <Button size="sm" variant="ghost" asChild>
          <Link href="/marketplace" target="_blank">
            View the shop <ExternalLinkIcon className="size-3.5" />
          </Link>
        </Button>
      </div>

      <div className="px-11 pb-12">
        {isFetched && templates.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nothing to review</EmptyTitle>
              <EmptyDescription>
                {status === "pending"
                  ? "No designers are waiting on a decision."
                  : `No ${status} listings.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((template) => {
              const thumbnail = template.thumbnailAsset as Media | null;
              const model = template.listing?.model ?? "free";
              return (
                <div key={template.id} className="flex flex-col rounded-xl border p-4">
                  <div className="bg-muted overflow-hidden rounded-lg border">
                    <AspectRatio ratio={4 / 3}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          thumbnail?.thumbnailURL
                            ? `${origin}${thumbnail.thumbnailURL}`
                            : "https://placehold.co/384x288.webp?text=No+preview"
                        }
                        alt={template.title}
                        loading="lazy"
                        className="size-full object-contain"
                        style={{ backgroundImage: "var(--srg-bg-checker)" }}
                      />
                    </AspectRatio>
                  </div>

                  <div className="grow pt-3">
                    <p className="font-medium">{template.title}</p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {templateCategoryLabel(template.category)} ·{" "}
                      {relationLabelOrDash(template.team)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge variant={model === "exclusive" ? "default" : "secondary"}>
                        {model === "exclusive"
                          ? formatPrice(
                              template.listing?.priceCents,
                              template.listing?.currency ?? "IDR",
                            )
                          : model === "included"
                            ? "With a plan"
                            : "Free"}
                      </Badge>
                      {/* A listing only shows while its template is public, so a
                          submission that is not is worth flagging at a glance. */}
                      {template.visibility !== "public" && (
                        <Badge variant="outline" className="text-amber-600">
                          Not published
                        </Badge>
                      )}
                    </div>

                    {template.description ? (
                      <p className="text-muted-foreground mt-2 line-clamp-3 text-sm">
                        {template.description}
                      </p>
                    ) : (
                      <p className="text-muted-foreground mt-2 text-sm italic">
                        No description.
                      </p>
                    )}

                    {template.listing?.submittedAt && (
                      <p className="text-muted-foreground mt-2 text-xs">
                        Submitted {dayjs(template.listing.submittedAt).fromNow()}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/t/${template.slug}`} target="_blank">
                        Preview
                      </Link>
                    </Button>

                    {status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          disabled={mutation.isPending}
                          onClick={() =>
                            decide(template, { status: "listed" }, `${template.title} is live.`)
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={mutation.isPending}
                          onClick={() => setRejecting(template)}
                        >
                          Reject
                        </Button>
                      </>
                    )}

                    {status === "listed" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={mutation.isPending}
                        onClick={() => setRejecting(template)}
                      >
                        Take down
                      </Button>
                    )}

                    {(status === "rejected" || status === "delisted") && (
                      <Button
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() =>
                          decide(template, { status: "listed" }, `${template.title} is live.`)
                        }
                      >
                        List it anyway
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(rejecting)}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setNote("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {rejecting?.listing?.status === "listed" ? "Take down" : "Reject"} “
              {rejecting?.title}”
            </DialogTitle>
            <DialogDescription>
              The designer sees this note beside their listing. Say what to change —
              a rejection without a reason just comes back unchanged.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="reviewNote">Note to the designer</Label>
            <Textarea
              id="reviewNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. The photos are stretched on mobile — set the cover image to cover rather than fill."
              autoFocus
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={mutation.isPending || !note.trim()}
              onClick={() =>
                rejecting &&
                decide(
                  rejecting,
                  {
                    status:
                      rejecting.listing?.status === "listed" ? "delisted" : "rejected",
                    reviewNote: note.trim(),
                  },
                  "The designer has been told.",
                )
              }
            >
              {mutation.isPending ? "Saving…" : "Send decision"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListView>
  );
}
