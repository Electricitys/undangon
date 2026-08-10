"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useEditor } from "@grapesjs/react";
import type { Editor } from "grapesjs";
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
import { formatPrice } from "@/components/constants";
import { useSpace } from "@/components/providers/space-provider";
import { TransferInstructions } from "@/components/pages/panel/billing/transfer-instructions";
import { PendingOrderNotice } from "@/components/pages/panel/billing/pending-order-notice";
import {
  orderConflictFrom,
  type OrderSummary,
} from "@/components/pages/panel/billing/types";
import { BLOCK_LOCKED_EVENT, type BlockLockedPayload } from "../use-block-insert";

type Step = "locked" | "transfer" | "conflict";

/**
 * Buying a block without leaving the canvas.
 *
 * The editor is full-screen and holds unsaved work, so sending a designer to
 * `/billing` mid-edit is a data-loss trap dressed as a checkout. Everything that
 * can happen here happens here — and the one path that genuinely cannot
 * (upgrading a plan) **saves first**, because a plan change is a different flow
 * on a different page and coming back to a stale canvas is worse than waiting a
 * second for a save.
 *
 * The purchase itself reuses `/billing`'s own two components, so buying a block
 * and upgrading a plan are visibly paid for the same way — there is one bank
 * transfer and one operator queue behind both.
 */
export const BuyBlockDialog = () => {
  const editor = useEditor() as Editor | undefined;
  const { activeTeamId } = useSpace();

  const [locked, setLocked] = useState<BlockLockedPayload | null>(null);
  const [step, setStep] = useState<Step>("locked");
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [conflict, setConflict] = useState<OrderSummary | null>(null);

  const { mutateAsync: buy, mutation } = useCustomMutation<OrderSummary>();

  useEffect(() => {
    if (!editor) return;
    const onLocked = (payload: BlockLockedPayload) => {
      setLocked(payload);
      setStep("locked");
      setOrder(null);
      setConflict(null);
    };
    editor.on(BLOCK_LOCKED_EVENT, onLocked);
    return () => {
      editor.off(BLOCK_LOCKED_EVENT, onLocked);
    };
  }, [editor]);

  const close = () => setLocked(null);

  const purchase = async () => {
    if (!locked) return;
    try {
      const res = await buy({
        method: "post",
        url: "/orders/request",
        values: {
          type: "block_purchase",
          blockId: locked.row.id,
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

  /** Save before leaving: the canvas holds unsaved work and this navigates away. */
  const upgrade = () => {
    editor?.Commands.run("core:save");
  };

  const title = locked?.row.title ?? "This block";

  return (
    <Dialog open={Boolean(locked)} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-lg">
        {step === "locked" && locked && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LockIcon className="size-4" />
                {title}
              </DialogTitle>
              <DialogDescription>
                {locked.reason === "needs_plan"
                  ? "This block comes with a paid plan. Upgrade and it unlocks here straight away — along with everything else in the marketplace on that tier."
                  : `Buy this block once and it is yours to use in any invitation in this space.`}
              </DialogDescription>
            </DialogHeader>

            {locked.reason === "needs_purchase" && (
              <div className="rounded-lg border bg-muted/40 p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Price
                </p>
                <p className="text-2xl font-semibold">
                  {formatPrice(locked.priceCents, locked.currency)}
                </p>
                {locked.row.designer && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    by {locked.row.designer.displayName}
                  </p>
                )}
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={close}>
                Not now
              </Button>
              {locked.reason === "needs_plan" ? (
                <Button asChild onClick={upgrade}>
                  <Link href="/billing/upgrade">
                    <SparklesIcon className="size-4" />
                    Save &amp; see plans
                    <ArrowRightIcon className="size-4" />
                  </Link>
                </Button>
              ) : (
                <Button onClick={purchase} disabled={mutation.isPending}>
                  {mutation.isPending ? "Recording…" : "Buy this block"}
                </Button>
              )}
            </DialogFooter>
          </>
        )}

        {step === "transfer" && order && (
          <>
            <DialogHeader>
              <DialogTitle>Almost yours</DialogTitle>
              <DialogDescription>
                Transfer the amount quoting this order number. The block unlocks in this
                editor as soon as we confirm it.
              </DialogDescription>
            </DialogHeader>
            <TransferInstructions order={order} />
            <DialogFooter>
              <Button onClick={close}>Done</Button>
            </DialogFooter>
          </>
        )}

        {step === "conflict" && conflict && (
          <>
            <DialogHeader>
              <DialogTitle>One order at a time</DialogTitle>
              <DialogDescription>
                This space already has an order awaiting payment.
              </DialogDescription>
            </DialogHeader>
            <PendingOrderNotice
              order={conflict}
              onCanceled={() => setStep("locked")}
              detailsHref="/billing"
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
