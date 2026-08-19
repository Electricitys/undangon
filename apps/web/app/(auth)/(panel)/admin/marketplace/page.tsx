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
import type {
  Block,
  BlockPack,
  Template,
} from "@/components/providers/payload-types";
import {
  blockRoleLabel,
  formatPrice,
  PAYLOAD_ADMIN_URL,
  templateCategoryLabel,
} from "@/components/constants";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";
import { useOrigin } from "@/components/hooks/use-hostname";
import { previewUrlOf } from "@/components/utils/preview-image";

dayjs.extend(relativeTime);

const TABS = [
  { label: "In review", value: "pending" },
  { label: "Live", value: "listed" },
  { label: "Rejected", value: "rejected" },
  { label: "Taken down", value: "delisted" },
];

/**
 * The three sellable kinds, reviewed in one queue.
 *
 * They share a listing lifecycle, a transition graph and a `PATCH
 * /<resource>/listing/:id` contract, so splitting them into three pages would
 * have produced three copies of this file that drift. What genuinely differs is
 * the one line under the title and whether there is a page to preview.
 */
const KINDS = [
  { label: "Templates", resource: "templates" as const, noun: "template" },
  { label: "Blocks", resource: "blocks" as const, noun: "block" },
  { label: "Packs", resource: "block-packs" as const, noun: "pack" },
];

type ReviewItem = Template & Block & BlockPack;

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
  const [kind, setKind] = useState(KINDS[0]!);
  const [rejecting, setRejecting] = useState<ReviewItem | null>(null);
  const [note, setNote] = useState("");

  const {
    result,
    query: { isFetched, refetch },
  } = useList<ReviewItem>({
    resource: kind.resource,
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: [{ field: "listing.status", operator: "eq", value: status }],
    meta: {
      // `select` is deliberately a union of all three shapes: Payload ignores a
      // key the collection does not have, and one map beats three that have to
      // be kept in step with three collections.
      select: {
        title: true,
        description: true,
        category: true,
        role: true,
        blocks: true,
        slug: true,
        visibility: true,
        coverAsset: true,
        thumbnailAsset: true,
        listing: true,
        team: true,
      },
      depth: 1,
    },
  });

  const { mutateAsync: patch, mutation } = useCustomMutation();

  const decide = async (
    template: ReviewItem,
    values: Record<string, unknown>,
    success: string,
  ) => {
    try {
      await patch({
        method: "patch",
        url: `/${kind.resource}/listing/${template.id}`,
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

      <div className="px-11 pb-3 flex flex-wrap items-center gap-2">
        {KINDS.map((entry) => (
          <Button
            key={entry.resource}
            size="sm"
            variant={kind.resource === entry.resource ? "secondary" : "ghost"}
            onClick={() => setKind(entry)}
          >
            {entry.label}
          </Button>
        ))}
      </div>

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
        {/* The default content fields each category's new templates start with.
            Edited in Payload admin for the same reason plan CRUD is: structural,
            rarely-touched platform data that would rot as a bespoke form.
            Rendered only when the admin origin is configured — `SERVER_URL` is the
            proxied `/api` path, so guessing would ship a dead link. */}
        {PAYLOAD_ADMIN_URL && (
          <Button size="sm" variant="ghost" asChild>
            <Link
              href={`${PAYLOAD_ADMIN_URL.replace(/\/$/, "")}/admin/collections/content-field-presets`}
              target="_blank"
              rel="noopener"
            >
              Content field presets <ExternalLinkIcon className="size-3.5" />
            </Link>
          </Button>
        )}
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
                  ? `No ${kind.noun} listings are waiting on a decision.`
                  : `No ${status} ${kind.noun} listings.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {templates.map((template) => {
              const thumbnailUrl = previewUrlOf(template, origin);
              const model = template.listing?.model ?? "free";
              // The one line that genuinely differs per kind. A block has no
              // page to open, so its cover above *is* the review — which is
              // exactly why `blockSubmissionProblems` insists on one.
              const subtitle =
                kind.resource === "templates"
                  ? templateCategoryLabel(template.category)
                  : kind.resource === "blocks"
                    ? blockRoleLabel(template.role)
                    : `${template.blocks?.length ?? 0} blocks`;
              return (
                <div key={template.id} className="flex flex-col rounded-xl border p-4">
                  <div className="bg-muted overflow-hidden rounded-lg border">
                    <AspectRatio ratio={4 / 3}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          thumbnailUrl ??
                          "https://placehold.co/384x288.webp?text=No+preview"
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
                      {subtitle} · {relationLabelOrDash(template.team)}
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
                      {/* A listing only shows while its item is public, so a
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
                    {kind.resource === "templates" ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/t/${template.slug}`} target="_blank">
                          Preview
                        </Link>
                      </Button>
                    ) : null}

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
