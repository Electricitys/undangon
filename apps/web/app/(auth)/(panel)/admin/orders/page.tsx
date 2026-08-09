"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useList, useUpdate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import { ExternalLinkIcon } from "lucide-react";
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
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/ui/table";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import type { Order, Plan, Team, User } from "@/components/providers/payload-types";
import {
  formatPrice,
  ORDER_STATUS_LABELS,
  orderStatusVariant,
  PAYLOAD_ADMIN_URL,
} from "@/components/constants";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";

dayjs.extend(relativeTime);

const TABS = [
  { label: "Awaiting payment", value: "pending" },
  { label: "Paid", value: "paid" },
  { label: "Canceled", value: "canceled" },
  { label: "Refunded", value: "refunded" },
  { label: "All", value: "all" },
];

/**
 * The operator queue for manual billing.
 *
 * Marking an order paid is the **only** action in the product that grants a
 * subscription or a license — the `afterChange` hook on `orders` does the
 * provisioning, so there is no separate "activate plan" button to fall out of
 * step with the ledger. That is why this page writes a status rather than
 * touching `subscriptions` directly.
 */
export default function AdminOrdersPage() {
  useDocumentTitle("Orders · Admin");

  const [status, setStatus] = useState("pending");
  const [confirming, setConfirming] = useState<Order | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [note, setNote] = useState("");

  const {
    result,
    query: { isFetched, refetch },
  } = useList<Order>({
    resource: "orders",
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters:
      status === "all"
        ? []
        : [{ field: "status", operator: "eq", value: status }],
    meta: { depth: 1 },
  });

  const { mutateAsync: update, mutation } = useUpdate<Order>();

  const orders = useMemo(() => result?.data ?? [], [result]);

  const setStatusOn = async (
    order: Order,
    next: "paid" | "canceled" | "refunded",
    extra: Record<string, unknown> = {},
  ) => {
    try {
      await update({
        resource: "orders",
        id: order.id,
        values: { status: next, ...extra },
        successNotification: false,
        errorNotification: false,
      });
      toast.success(
        next === "paid"
          ? `${order.orderNumber} marked paid — entitlements granted.`
          : `${order.orderNumber} marked ${next}.`,
      );
      setConfirming(null);
      setPaymentRef("");
      setNote("");
      await refetch();
    } catch (err) {
      // Provisioning throws rather than swallowing, so a failed grant surfaces
      // here instead of leaving a paid order with nothing behind it.
      toast.error(
        err instanceof Error ? err.message : "Could not update that order.",
      );
    }
  };

  return (
    <ListView>
      <ListViewHeader title="Orders" />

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
        {/* Plan CRUD lives in Payload admin — rare, structural work that would
            rot as a bespoke form. Rendered only when the admin origin is
            configured: `SERVER_URL` is the proxied `/api` path, so guessing
            would ship a dead link. */}
        {PAYLOAD_ADMIN_URL && (
          <Button size="sm" variant="ghost" asChild>
            <Link
              href={`${PAYLOAD_ADMIN_URL.replace(/\/$/, "")}/admin/collections/plans`}
              target="_blank"
              rel="noopener"
            >
              Edit plans <ExternalLinkIcon className="size-3.5" />
            </Link>
          </Button>
        )}
      </div>

      <div className="px-11 pb-12">
        {isFetched && orders.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nothing here</EmptyTitle>
              <EmptyDescription>
                {status === "pending"
                  ? "No upgrade requests are waiting for payment."
                  : `No ${status} orders.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Space</TableHead>
                  <TableHead>Requested by</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      {order.orderNumber}
                    </TableCell>
                    <TableCell>{relationLabelOrDash(order.team as Team)}</TableCell>
                    <TableCell>{relationLabelOrDash(order.requestedBy as User)}</TableCell>
                    <TableCell>
                      {order.type === "template_purchase"
                        ? `Template ${relationLabelOrDash(order.template)}`
                        : order.type === "team_create"
                          ? /* The team does not exist yet, so name it and the
                               plan it will run on — that pair is what marking
                               this paid actually creates. */
                            `New team “${order.teamName ?? "—"}” · ${relationLabelOrDash(
                              order.plan as Plan,
                            )}`
                          : relationLabelOrDash(order.plan as Plan)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums whitespace-nowrap">
                      {formatPrice(order.amountCents, order.currency ?? "IDR")}
                    </TableCell>
                    <TableCell>
                      <Badge variant={orderStatusVariant(order.status)}>
                        {ORDER_STATUS_LABELS[order.status] ?? order.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {order.createdAt ? dayjs(order.createdAt).fromNow() : "—"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {order.status === "pending" && (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            disabled={mutation.isPending}
                            onClick={() => setConfirming(order)}
                          >
                            Mark paid
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={mutation.isPending}
                            onClick={() => setStatusOn(order, "canceled")}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                      {order.status === "paid" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={mutation.isPending}
                          onClick={() => setStatusOn(order, "refunded")}
                        >
                          Refund
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-4">
          Marking an order paid provisions it immediately — a plan, extra seats, or
          a template licence depending on the type.{" "}
          <strong>Refunding reverses none of them.</strong> That is deliberate:
          withdrawing seats can lock a colleague out mid-edit, and revoking a
          licence for a template someone has already built on is rarely what a
          refund means. Undo it explicitly on{" "}
          <Link href="/admin/subscriptions" className="underline">
            Subscriptions
          </Link>{" "}
          if that is what you intend.
        </p>
      </div>

      <Dialog
        open={Boolean(confirming)}
        onOpenChange={(open) => !open && setConfirming(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm payment received</DialogTitle>
            <DialogDescription>
              This grants{" "}
              <span className="font-medium text-foreground">
                {relationLabelOrDash(confirming?.plan as Plan)}
              </span>{" "}
              to{" "}
              <span className="font-medium text-foreground">
                {relationLabelOrDash(confirming?.team as Team)}
              </span>{" "}
              straight away.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="paymentRef">Bank reference</Label>
              <Input
                id="paymentRef"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g. TRF/20260808/91823"
              />
              <p className="text-xs text-muted-foreground">
                Recorded on the order so the transfer can be reconciled later.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="note">Note</Label>
              <Textarea
                id="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional — anything the next operator should know."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button
              disabled={mutation.isPending}
              onClick={() =>
                confirming &&
                setStatusOn(confirming, "paid", {
                  ...(paymentRef ? { paymentRef } : {}),
                  ...(note ? { note } : {}),
                })
              }
            >
              {mutation.isPending ? "Recording…" : "Mark paid"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListView>
  );
}
