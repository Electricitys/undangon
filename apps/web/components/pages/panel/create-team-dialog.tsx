"use client";

import * as React from "react";
import { useCustomMutation, useList } from "@refinedev/core";
import { toast } from "sonner";
import { UsersIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Input } from "@repo/ui/components/ui/input";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Field, FieldLabel } from "@repo/ui/components/ui/field";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { useSpace } from "@/components/providers/space-provider";
import type { Plan } from "@/components/providers/payload-types";
import {
  formatPrice,
  planIntervalLabel,
  planKindOf,
} from "@/components/constants";
import { PendingOrderNotice } from "@/components/pages/panel/billing/pending-order-notice";
import { TransferInstructions } from "@/components/pages/panel/billing/transfer-instructions";
import {
  orderConflictFrom,
  type OrderSummary,
} from "@/components/pages/panel/billing/types";

/**
 * Buying a team space.
 *
 * This used to create a team outright. It cannot any more: a shared team is a
 * billable subject, `POST /teams` is closed to customers, and the row is created
 * by an operator confirming the transfer (`Orders/provisioning.ts`). So the
 * dialog records an order and hands back an order number — the same manual
 * checkout as every other purchase, kept in a dialog because "name it and pick a
 * plan" is one decision, not the three the full upgrade flow walks through.
 *
 * **The plan list is filtered to `kind: 'team'` plans**, matching the API rather
 * than restating it: `POST /orders/request` refuses a `team_create` on anything
 * else. Showing one here and failing on submit would be the worse half of that.
 *
 * The kind is an explicit label rather than the seat count it used to be derived
 * from. Both still hold — a team plan is refused at the schema unless it grants
 * more than one seat — but only the label can express the case that made it
 * necessary: Profesional grants one seat, is sold to designers, and is still a
 * *business* tier rather than a team one.
 */
export function CreateTeamDialog({
  open,
  onOpenChange,
  onOrdered,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fired once the order is recorded — the caller usually refetches billing. */
  onOrdered?: (order: OrderSummary) => void;
}) {
  const { personalTeam } = useSpace();

  const [name, setName] = React.useState("");
  const [planId, setPlanId] = React.useState<number | null>(null);
  const [order, setOrder] = React.useState<OrderSummary | null>(null);
  const [conflict, setConflict] = React.useState<OrderSummary | null>(null);

  const { result: plansResult, query: plansQuery } = useList<Plan>({
    resource: "plans",
    pagination: { pageSize: 20 },
    sorters: [{ field: "sortOrder", order: "asc" }],
    queryOptions: { enabled: open },
  });

  // The order lands on the buyer's personal space, so that is where an existing
  // one would be blocking. Checked up front for the same reason the upgrade flow
  // does it: a customer should meet the one-order-at-a-time rule as a reminder,
  // not as a failed submit.
  const { result: openResult, query: openQuery } = useList<OrderSummary>({
    resource: "orders",
    pagination: { pageSize: 1 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: personalTeam
      ? [
          { field: "team", operator: "eq", value: personalTeam.id },
          { field: "status", operator: "eq", value: "pending" },
        ]
      : [],
    queryOptions: { enabled: open && personalTeam != null },
    meta: { depth: 1 },
  });

  const { mutateAsync: requestOrder, mutation } =
    useCustomMutation<OrderSummary>();

  const teamPlans = React.useMemo(
    () =>
      (plansResult?.data ?? []).filter(
        (plan) =>
          plan.isActive !== false &&
          (plan.priceCents ?? 0) > 0 &&
          planKindOf(plan) === "team",
      ),
    [plansResult],
  );

  const selected = teamPlans.find((plan) => plan.id === planId) ?? null;
  const openOrder =
    conflict ?? (openResult?.data?.[0] as OrderSummary | undefined) ?? null;
  const loading = plansQuery.isLoading || openQuery.isLoading;

  // Reset on close so reopening does not resume someone else's half-filled form.
  const close = (next: boolean) => {
    onOpenChange(next);
    if (next) return;
    setName("");
    setPlanId(null);
    setOrder(null);
    setConflict(null);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !selected) return;
    try {
      const res = await requestOrder({
        method: "post",
        url: "/orders/request",
        values: {
          type: "team_create",
          teamName: name.trim(),
          planId: selected.id,
        },
        successNotification: false,
        errorNotification: false,
      });
      setOrder(res.data);
      onOrdered?.(res.data);
    } catch (err) {
      // The backstop for a stale tab: an order was opened between this dialog
      // loading and this click.
      const clash = orderConflictFrom(err);
      if (clash) {
        setConflict(clash.order);
        toast.info("You already have an order awaiting payment.");
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Could not record that order.",
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        {order ? (
          <>
            <DialogHeader>
              <DialogTitle>Almost there</DialogTitle>
              <DialogDescription>
                Your order is recorded. We create{" "}
                <span className="text-foreground font-medium">{name}</span> and
                activate its plan once the transfer is confirmed.
              </DialogDescription>
            </DialogHeader>
            <TransferInstructions order={order} />
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : openOrder ? (
          <>
            <DialogHeader>
              <DialogTitle>One thing first</DialogTitle>
              <DialogDescription>
                You have an order in flight. Settle or withdraw it before
                starting another.
              </DialogDescription>
            </DialogHeader>
            <PendingOrderNotice
              order={openOrder}
              detailsHref="/billing"
              onCanceled={() => {
                setConflict(null);
                openQuery.refetch();
              }}
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Create a team</DialogTitle>
              <DialogDescription>
                A team is a shared space — invitations and templates created in
                it are visible to everyone you add. It runs on its own plan, so
                it starts when the plan is paid for.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={submit} className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="team-name">Team name</FieldLabel>
                <Input
                  id="team-name"
                  autoFocus
                  required
                  maxLength={80}
                  placeholder="e.g. Acme Events"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel>Plan</FieldLabel>
                {loading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-16 w-full" />
                  </div>
                ) : teamPlans.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No team plan is available right now. Please contact us.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {teamPlans.map((plan) => {
                      const active = plan.id === planId;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setPlanId(plan.id)}
                          aria-pressed={active}
                          className={`w-full rounded-lg border p-4 text-left transition ${
                            active
                              ? "border-primary ring-primary/30 ring-2"
                              : "hover:border-muted-foreground/40"
                          }`}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            {/*
                             * Name *and* term: Agency is sold monthly and
                             * yearly under one name, so the term has to sit
                             * with the name rather than only beside the price.
                             */}
                            <span className="flex items-center gap-2 font-medium">
                              {plan.name}
                              <Badge variant="outline" className="font-normal">
                                {planIntervalLabel(plan.interval)}
                              </Badge>
                            </span>
                            <span className="font-semibold">
                              {formatPrice(
                                plan.priceCents,
                                plan.currency ?? "IDR",
                              )}
                              <span className="text-muted-foreground ml-1 text-xs font-normal">
                                {planIntervalLabel(plan.interval)}
                              </span>
                            </span>
                          </div>
                          <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                            <UsersIcon className="size-3.5" />
                            {plan.features?.seats ?? 1} members included
                            {plan.tagline ? ` · ${plan.tagline}` : ""}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Field>

              <p className="text-muted-foreground text-xs">
                Nothing is charged here. The next step gives you an order number
                to transfer against, and the team appears once we confirm it —
                usually within one business day.
              </p>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => close(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={mutation.isPending || !name.trim() || !selected}
                >
                  {mutation.isPending ? <Spinner /> : "Confirm and pay"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
