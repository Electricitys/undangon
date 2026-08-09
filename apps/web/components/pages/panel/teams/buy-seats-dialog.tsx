"use client";

import { FC, useEffect, useState } from "react";
import Link from "next/link";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Separator } from "@repo/ui/components/ui/separator";
import { formatPrice } from "@/components/constants";
import { TransferInstructions } from "@/components/pages/panel/billing/transfer-instructions";
import { PendingOrderNotice } from "@/components/pages/panel/billing/pending-order-notice";
import {
  orderConflictFrom,
  type OrderSummary,
} from "@/components/pages/panel/billing/types";

type Step = "choose" | "transfer" | "conflict";

/**
 * Buy extra seats for a team.
 *
 * A dialog rather than a second full-screen flow: `/billing/upgrade` is a *plan
 * chooser* with a real comparison to make, while this is one number. It reuses the
 * same `TransferInstructions` and `PendingOrderNotice` the upgrade flow uses, so a
 * seat purchase and a plan upgrade are visibly paid for the same way — which
 * matters when both arrive in the same operator queue.
 *
 * Seats ride the plan term, so there is no separate renewal date to explain; that
 * is stated here rather than left to be discovered on the invoice.
 */
export const BuySeatsDialog: FC<{
  teamId: number;
  seatPriceCents: number | null | undefined;
  currentSeats: number;
  membersCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPurchased?: () => void;
}> = ({
  teamId,
  seatPriceCents,
  currentSeats,
  membersCount,
  open,
  onOpenChange,
  onPurchased,
}) => {
  const [step, setStep] = useState<Step>("choose");
  const [quantity, setQuantity] = useState(1);
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [conflict, setConflict] = useState<OrderSummary | null>(null);

  const { mutateAsync: buy, mutation } = useCustomMutation<OrderSummary>();

  useEffect(() => {
    if (!open) return;
    setStep("choose");
    setOrder(null);
    setConflict(null);
    // Default to however many people are already over the line, so the common
    // case — "I tried to add someone and could not" — is one click.
    setQuantity(Math.max(1, membersCount - currentSeats + 1));
  }, [open, membersCount, currentSeats]);

  const total = (seatPriceCents ?? 0) * quantity;

  const submit = async () => {
    try {
      const res = await buy({
        method: "post",
        url: "/orders/request",
        values: { type: "seat_addon", teamId, quantity },
        successNotification: false,
        errorNotification: false,
      });
      setOrder(res.data);
      setStep("transfer");
      onPurchased?.();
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {step === "choose" && (
          <>
            <DialogHeader>
              <DialogTitle>Add seats</DialogTitle>
              <DialogDescription>
                A seat is one person in this space. Seats last as long as the plan
                they are added to — there is no separate renewal date.
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
              <div>
                <p className="text-sm font-medium">How many?</p>
                <p className="text-muted-foreground text-xs">
                  {currentSeats} now · {membersCount} member
                  {membersCount === 1 ? "" : "s"} in the team
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="One fewer seat"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  <MinusIcon className="size-4" />
                </Button>
                <span className="w-10 text-center text-lg font-semibold tabular-nums">
                  {quantity}
                </span>
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="One more seat"
                  onClick={() => setQuantity((q) => Math.min(100, q + 1))}
                >
                  <PlusIcon className="size-4" />
                </Button>
              </div>
            </div>

            <Separator />

            <div className="flex items-baseline justify-between">
              <span className="text-muted-foreground text-sm">
                {quantity} × {formatPrice(seatPriceCents)}
              </span>
              <span className="text-2xl font-semibold">{formatPrice(total)}</span>
            </div>
            <p className="text-muted-foreground text-xs">
              Paid by transfer and added once we confirm it. The space will have{" "}
              <span className="text-foreground font-medium">
                {currentSeats + quantity} seats
              </span>
              .
            </p>

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={mutation.isPending} onClick={submit}>
                {mutation.isPending ? "Recording…" : "Request seats"}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === "transfer" && order && (
          <>
            <DialogHeader>
              <DialogTitle>Complete your transfer</DialogTitle>
              <DialogDescription>
                The seats are added as soon as we confirm the payment.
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
              onCanceled={() => setStep("choose")}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
