"use client";

import { FC, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { ArrowRightIcon, LockIcon, SparklesIcon } from "lucide-react";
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
import { formatPrice } from "@/components/constants";
import { useSpace } from "@/components/providers/space-provider";
import { TransferInstructions } from "@/components/pages/panel/billing/transfer-instructions";
import { PendingOrderNotice } from "@/components/pages/panel/billing/pending-order-notice";
import {
  orderConflictFrom,
  type OrderSummary,
} from "@/components/pages/panel/billing/types";

/** The bits of a template this dialog needs. Deliberately not the whole document. */
export type UsableTemplate = {
  id: number;
  title: string;
  listing?: {
    model?: string | null;
    priceCents?: number | null;
    currency?: string | null;
  } | null;
};

/** Shape of the 402 detail from `POST /invitations/from-template`. */
export type LockedDetail = {
  code: "needs_plan" | "needs_purchase";
  priceCents?: number;
  currency?: string;
};

export const lockedFrom = (err: unknown): LockedDetail | null => {
  const candidate = (err as { errors?: unknown[] } | null)?.errors?.[0] as
    | LockedDetail
    | undefined;
  if (candidate?.code === "needs_plan" || candidate?.code === "needs_purchase") {
    return candidate;
  }
  return null;
};

type Step = "name" | "locked" | "transfer" | "conflict";

/**
 * Starts an invitation from a template.
 *
 * The whole point is that **the client no longer copies anything**. It posts a
 * template id and a title to `POST /invitations/from-template`; the server checks
 * the entitlement, copies the design, and records the usage. So this component
 * cannot know in advance whether the user is allowed — and does not try to. It
 * asks, and turns a `402` into the right next step:
 *
 * - `needs_plan` → the template is included with a paid plan; send them to upgrade.
 * - `needs_purchase` → record a purchase order and show the transfer details,
 *   reusing the same two components `/billing` uses so a template purchase and a
 *   plan upgrade are paid for in visibly the same way.
 *
 * A `409` means the space already has an order in flight — the same one-order-at-a-
 * time rule as upgrades, surfaced with the same reminder.
 */
export const UseTemplateDialog: FC<{
  template: UsableTemplate | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Skip straight to the locked step. For callers that already attempted the
   * create themselves and were refused — without this they would reopen on the
   * naming step and make the user ask a second time to be told no.
   */
  initialLocked?: LockedDetail | null;
}> = ({ template, open, onOpenChange, initialLocked = null }) => {
  const router = useRouter();
  const { activeTeamId } = useSpace();

  const [step, setStep] = useState<Step>("name");
  const [title, setTitle] = useState("");
  const [locked, setLocked] = useState<LockedDetail | null>(null);
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [conflict, setConflict] = useState<OrderSummary | null>(null);

  const { mutateAsync: create, mutation: createMutation } = useCustomMutation<{
    id: number;
  }>();
  const { mutateAsync: buy, mutation: buyMutation } =
    useCustomMutation<OrderSummary>();

  // Reset per template, so reopening on a different card never shows the last
  // card's price or a stale locked state.
  useEffect(() => {
    if (!open) return;
    setStep(initialLocked ? "locked" : "name");
    setLocked(initialLocked);
    setOrder(null);
    setConflict(null);
    setTitle(template ? `${template.title}` : "");
  }, [open, template, initialLocked]);

  const submit = async () => {
    if (!template || !title.trim()) return;
    try {
      const res = await create({
        method: "post",
        url: "/invitations/from-template",
        values: {
          templateId: template.id,
          title: title.trim(),
          ...(activeTeamId ? { teamId: activeTeamId } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });
      // Straight into the content form — the point of using a template is to fill
      // it in, not to look at a list.
      router.replace(`/invitations/edit/${res.data.id}`);
    } catch (err) {
      const lock = lockedFrom(err);
      if (lock) {
        setLocked(lock);
        setStep("locked");
        return;
      }
      // Quota rejections arrive here with their own user-facing message.
      toast.error(
        err instanceof Error ? err.message : "Could not start that invitation.",
      );
    }
  };

  const purchase = async () => {
    if (!template) return;
    try {
      const res = await buy({
        method: "post",
        url: "/orders/request",
        values: {
          type: "template_purchase",
          templateId: template.id,
          ...(activeTeamId ? { teamId: activeTeamId } : {}),
        },
        successNotification: false,
        errorNotification: false,
      });
      setOrder(res.data);
      setStep("transfer");
    } catch (err) {
      const open = orderConflictFrom(err);
      if (open) {
        setConflict(open.order);
        setStep("conflict");
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not record that order.");
    }
  };

  const price = formatPrice(
    locked?.priceCents ?? template?.listing?.priceCents,
    locked?.currency ?? template?.listing?.currency ?? "IDR",
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {step === "name" && (
          <>
            <DialogHeader>
              <DialogTitle>Start from “{template?.title}”</DialogTitle>
              <DialogDescription>
                We copy the design into a new invitation of your own. Later changes
                by the designer never disturb it.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="invitationTitle">Invitation title</Label>
              <Input
                id="invitationTitle"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sarah &amp; Bimo"
                autoFocus
              />
              <p className="text-muted-foreground text-xs">
                Only you see this — it is how you will find it in your list.
              </p>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                disabled={createMutation.isPending || !title.trim()}
                onClick={submit}
              >
                {createMutation.isPending ? "Creating…" : "Create invitation"}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "locked" && locked?.code === "needs_plan" && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <SparklesIcon className="size-4" /> Included with a paid plan
              </DialogTitle>
              <DialogDescription>
                This template — and every other premium one — is unlocked by any paid
                plan. Nothing is charged automatically.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Not now
              </Button>
              <Button asChild>
                <Link href="/billing/upgrade">
                  See plans <ArrowRightIcon className="size-4" />
                </Link>
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "locked" && locked?.code === "needs_purchase" && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LockIcon className="size-4" /> Buy “{template?.title}”
              </DialogTitle>
              <DialogDescription>
                A one-time purchase. Once confirmed it is yours to edit and publish
                as often as you like.
              </DialogDescription>
            </DialogHeader>

            <p className="text-2xl font-semibold">{price}</p>
            <p className="text-muted-foreground text-sm">
              Paid by transfer and activated once we confirm it — no card is stored.
            </p>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={buyMutation.isPending} onClick={purchase}>
                {buyMutation.isPending ? "Recording…" : "Buy this template"}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "transfer" && order && (
          <>
            <DialogHeader>
              <DialogTitle>Complete your transfer</DialogTitle>
              <DialogDescription>
                The template unlocks as soon as we confirm the payment.
              </DialogDescription>
            </DialogHeader>
            <TransferInstructions order={order} />
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button asChild>
                <Link href="/billing">View billing</Link>
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "conflict" && conflict && (
          <>
            <DialogHeader>
              <DialogTitle>One order at a time</DialogTitle>
              <DialogDescription>
                Finish or withdraw the order you already have, then come back.
              </DialogDescription>
            </DialogHeader>
            <PendingOrderNotice
              order={conflict}
              detailsHref="/billing"
              onCanceled={() => setStep("locked")}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
