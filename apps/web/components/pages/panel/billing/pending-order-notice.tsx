"use client";

import { FC, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { ClockIcon } from "lucide-react";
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
import type { OrderSummary } from "./types";

type PendingOrderNoticeProps = {
  order: OrderSummary;
  /** Called after a successful cancel, so the caller can refetch and move on. */
  onCanceled?: () => void;
  /** Shown alongside Cancel. Omit on the flow, where the CTA is the flow itself. */
  detailsHref?: string;
};

/**
 * The reminder a customer sees when they already have an order awaiting payment.
 *
 * This is the *front* of the one-order-at-a-time rule, and it exists so nobody
 * meets the back of it: the upgrade flow shows this instead of the plan picker,
 * so a second request is never attempted rather than attempted and refused. The
 * two exits are the two honest options — withdraw this order, or leave it alone
 * and wait for us to confirm the transfer.
 */
export const PendingOrderNotice: FC<PendingOrderNoticeProps> = ({
  order,
  onCanceled,
  detailsHref,
}) => {
  const [confirming, setConfirming] = useState(false);
  const { mutateAsync: cancel, mutation } = useCustomMutation();

  const cancelOrder = async () => {
    try {
      await cancel({
        method: "patch",
        url: `/orders/cancel/${order.id}`,
        values: {},
        successNotification: false,
        errorNotification: false,
      });
      toast.success(`Order ${order.orderNumber} withdrawn.`);
      setConfirming(false);
      onCanceled?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not withdraw that order.",
      );
    }
  };

  return (
    <>
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5">
        <div className="flex items-start gap-3">
          <ClockIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-500" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">You already have an order awaiting payment</p>
            <p className="text-muted-foreground mt-1 text-sm">
              We activate a plan once your transfer is confirmed. You can keep
              waiting, or withdraw this order and start a different one — but not
              both at once, so a single transfer is never ambiguous.
            </p>

            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">Order</dt>
              <dd className="font-mono">{order.orderNumber}</dd>
              {order.plan && (
                <>
                  <dt className="text-muted-foreground">Plan</dt>
                  <dd>{order.plan.name}</dd>
                </>
              )}
              {order.teamName && (
                <>
                  <dt className="text-muted-foreground">New team</dt>
                  <dd>{order.teamName}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="tabular-nums">
                {formatPrice(order.amountCents, order.currency ?? "IDR")}
              </dd>
              <dt className="text-muted-foreground">Requested</dt>
              <dd>
                {order.createdAt
                  ? dayjs(order.createdAt).format("D MMM YYYY, HH:mm")
                  : "—"}
              </dd>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2">
              {detailsHref && (
                <Button asChild size="sm" variant="outline">
                  <Link href={detailsHref}>View billing</Link>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={mutation.isPending}
                onClick={() => setConfirming(true)}
              >
                Withdraw this order
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw order {order.orderNumber}?</DialogTitle>
            <DialogDescription>
              Only do this if you have <strong>not</strong> transferred the money
              yet. If you already have, leave the order open and let us confirm it
              — withdrawing it will not stop a transfer that is on its way.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              disabled={mutation.isPending}
              onClick={cancelOrder}
            >
              {mutation.isPending ? "Withdrawing…" : "Withdraw order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
