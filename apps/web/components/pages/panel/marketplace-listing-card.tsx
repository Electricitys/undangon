"use client";

import { FC, useEffect, useState } from "react";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import dayjs from "dayjs";
import { AlertTriangleIcon, StoreIcon } from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  formatPrice,
  MARKETPLACE_PAID_ITEMS_ENABLED,
} from "@/components/constants";

/** Mirrors the shared `listing` group on templates, blocks and packs. */
export type MarketplaceListingTerms = {
  status?: string | null;
  model?: string | null;
  priceCents?: number | null;
  currency?: string | null;
  revenueSharePercent?: number | null;
  submittedAt?: string | null;
  listedAt?: string | null;
  reviewNote?: string | null;
};

const statusCopy = (noun: string): Record<string, { label: string; help: string }> => ({
  none: {
    label: "Not listed",
    help: `Only people you share it with can use this ${noun}.`,
  },
  pending: {
    label: "In review",
    help: "We are checking it over. This usually takes a day.",
  },
  listed: { label: "Live", help: "Listed in the public marketplace." },
  rejected: {
    label: "Changes needed",
    help: "Have a look at the note below, then submit again.",
  },
  delisted: {
    label: "Taken down",
    help: "We removed this listing. The note below says why.",
  },
});

/**
 * What each sale model means for the designer.
 *
 * `included` deliberately does **not** say "you earn a royalty". Included uses are
 * recorded against the item and shown on `/studio/earnings`, but nothing prices
 * them — there is no per-use rate anywhere in the product — so promising income
 * here would be the same unkeepable promise that `exclusive` is closed for.
 */
const MODEL_COPY: Record<string, string> = {
  free: "Anyone with an account can use it. No earnings.",
  included:
    "Unlocked by any plan — the free tier included, while the launch offer runs. Every use is recorded against it in your earnings report — the rate paid for an included use is not set yet.",
  exclusive: "Bought once, at your price. You keep the majority of each sale.",
};

/**
 * Sell this template — the designer's side of the marketplace.
 *
 * Lives beside `PublishCard` rather than inside it because publishing and listing
 * are genuinely different decisions with different owners: publishing is the
 * designer's alone and takes effect immediately, listing is reviewed. Keeping them
 * as two cards is what makes "public but not for sale" — the ordinary state of the
 * free catalog — an obvious thing rather than a confusing one.
 *
 * Everything goes through `PATCH /templates/listing/:id`, which is why the terms
 * and the submit live together: a designer sets a price and submits in one request,
 * and the server validates the pair.
 */
export const MarketplaceListingCard: FC<{
  itemId: number | string;
  /**
   * The collection slug the listing endpoint lives under — `templates`,
   * `blocks` or `block-packs`. Every kind exposes the same
   * `PATCH /<slug>/listing/:id` contract, which is what lets one card drive all
   * three: the review lifecycle, the three sale models and the revenue split are
   * the same deal whatever is being sold.
   */
  resource?: "templates" | "blocks" | "block-packs";
  /** What to call the thing in copy. */
  noun?: string;
  listing?: MarketplaceListingTerms | null;
  /** Blocks submission with the real reason, before a round trip. */
  isPublic: boolean;
  canSell: boolean;
  onChanged?: () => void;
}> = ({
  itemId,
  resource = "templates",
  noun = "template",
  listing,
  isPublic,
  canSell,
  onChanged,
}) => {
  const status = listing?.status ?? "none";
  const copyMap = statusCopy(noun);
  const copy = copyMap[status] ?? copyMap.none!;

  const [model, setModel] = useState(listing?.model ?? "free");
  const [price, setPrice] = useState(
    listing?.priceCents ? String(Math.round(listing.priceCents / 100)) : "",
  );

  // Re-sync when the record refetches after a save, or the form would keep showing
  // what was typed before the server had its say.
  useEffect(() => {
    setModel(listing?.model ?? "free");
    setPrice(listing?.priceCents ? String(Math.round(listing.priceCents / 100)) : "");
  }, [listing?.model, listing?.priceCents]);

  /**
   * Per-item sales are paused until payouts exist (the API enforces it; this only
   * hides the choice). The option is still rendered for an item that *already*
   * carries the model, so a legacy listing shows its real terms rather than
   * snapping the select to a value nobody chose — and converting it stays an
   * explicit act by the designer rather than a silent one by this component.
   */
  const paidItemsOpen = MARKETPLACE_PAID_ITEMS_ENABLED;
  const isLegacyPaid = !paidItemsOpen && listing?.model === "exclusive";
  const showPaidOption = paidItemsOpen || isLegacyPaid;

  const { mutateAsync: patch, mutation } = useCustomMutation();

  const send = async (values: Record<string, unknown>, success: string) => {
    try {
      await patch({
        method: "patch",
        url: `/${resource}/listing/${itemId}`,
        values,
        successNotification: false,
        errorNotification: false,
      });
      toast.success(success);
      onChanged?.();
    } catch (err) {
      // The endpoint returns every problem with a submission, not just the first,
      // so a designer can fix them in one pass.
      const problems = (err as { errors?: { problems?: string[] }[] })?.errors?.[0]
        ?.problems;
      if (problems?.length) {
        toast.error("Not ready to list yet", { description: problems.join(" · ") });
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not update the listing.");
    }
  };

  const terms = {
    model,
    // Stored in minor units platform-wide; the input is in whole rupiah because
    // nobody types 2500000 for Rp 25.000.
    ...(model === "exclusive" ? { priceCents: (Number(price) || 0) * 100 } : {}),
  };

  const editable = status === "none" || status === "rejected" || status === "delisted";
  const sellerShare = 100 - (listing?.revenueSharePercent ?? 30);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <StoreIcon className="text-muted-foreground size-4" />
              Marketplace
            </CardTitle>
            <CardDescription>{copy.help}</CardDescription>
          </div>
          <Badge
            variant={
              status === "listed"
                ? "default"
                : status === "pending"
                  ? "secondary"
                  : "outline"
            }
          >
            {copy.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!canSell && (
          <p className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-500">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            Selling in the marketplace needs a plan that allows it — see Billing.
          </p>
        )}

        {listing?.reviewNote && (
          <div className="bg-muted/50 rounded-md border p-3">
            <p className="text-xs font-medium">Note from review</p>
            <p className="text-muted-foreground mt-1 text-sm">{listing.reviewNote}</p>
          </div>
        )}

        {editable ? (
          <>
            <div className="space-y-1.5">
              <Label>How it is sold</Label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="included">Included with a plan</SelectItem>
                  {showPaidOption && (
                    <SelectItem value="exclusive" disabled={isLegacyPaid}>
                      Buy once
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">{MODEL_COPY[model]}</p>
              {isLegacyPaid && model === "exclusive" && (
                <p className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-500">
                  <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
                  Selling items one by one is paused while we finish paying
                  designers out. Choose Free or Included with a plan to list this{" "}
                  {noun}.
                </p>
              )}
            </div>

            {model === "exclusive" && showPaidOption && (
              <div className="space-y-1.5">
                <Label htmlFor="listingPrice">Price (IDR)</Label>
                <Input
                  id="listingPrice"
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
                  placeholder="25000"
                />
                <p className="text-muted-foreground text-xs">
                  You keep {sellerShare}% —{" "}
                  {formatPrice(((Number(price) || 0) * 100 * sellerShare) / 100)} of
                  every sale.
                </p>
              </div>
            )}

            <Separator />

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => send(terms, "Terms saved.")}
              >
                Save terms
              </Button>
              <Button
                size="sm"
                disabled={
                  mutation.isPending ||
                  !isPublic ||
                  !canSell ||
                  // The API refuses this too; the button is the earlier, kinder no.
                  (model === "exclusive" && !paidItemsOpen)
                }
                onClick={() => send({ ...terms, status: "pending" }, "Submitted for review.")}
              >
                Submit for review
              </Button>
            </div>

            {!isPublic && (
              <p className="text-muted-foreground text-xs">
                Publish the {noun} first — a listing only shows while it is public.
              </p>
            )}
          </>
        ) : (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Sold as</dt>
              <dd>
                {model === "exclusive"
                  ? formatPrice(listing?.priceCents, listing?.currency ?? "IDR")
                  : model === "included"
                    ? "Included with a plan"
                    : "Free"}
              </dd>
              {model === "exclusive" && (
                <>
                  <dt className="text-muted-foreground">Your share</dt>
                  <dd>{sellerShare}%</dd>
                </>
              )}
              {listing?.listedAt && (
                <>
                  <dt className="text-muted-foreground">Live since</dt>
                  <dd>{dayjs(listing.listedAt).format("D MMM YYYY")}</dd>
                </>
              )}
              {status === "pending" && listing?.submittedAt && (
                <>
                  <dt className="text-muted-foreground">Submitted</dt>
                  <dd>{dayjs(listing.submittedAt).format("D MMM YYYY")}</dd>
                </>
              )}
            </dl>

            <Separator />

            <Button
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() =>
                send(
                  { status: "none" },
                  status === "pending"
                    ? "Submission withdrawn."
                    : "Taken off the marketplace.",
                )
              }
            >
              {status === "pending" ? "Withdraw submission" : "Take off marketplace"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};
