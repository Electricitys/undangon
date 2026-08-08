"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useCreate, useList, useUpdate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import { PlusIcon } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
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
import type { Plan, Subscription, Team } from "@/components/providers/payload-types";
import {
  isLiveSubscriptionStatus,
  SUBSCRIPTION_STATUS_LABELS,
} from "@/components/constants";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";

dayjs.extend(relativeTime);

/**
 * Granting and revoking plans by hand.
 *
 * This is the *second* way a subscription comes into existence — the first, and
 * the normal one, is an order being marked paid. This page exists for the cases
 * an order cannot express: a comped account, a partner, a migration from before
 * billing existed. Those all carry a `note`, because "why does this team have
 * Studio for free" is the question a future operator will ask.
 *
 * Only one live subscription per team is possible (a unique key in the
 * database), so granting to a team that already has one moves it rather than
 * stacking.
 */
export default function AdminSubscriptionsPage() {
  useDocumentTitle("Subscriptions · Admin");

  const [granting, setGranting] = useState(false);
  const [teamId, setTeamId] = useState("");
  const [planId, setPlanId] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [note, setNote] = useState("");

  const {
    result,
    query: { isFetched, refetch },
  } = useList<Subscription>({
    resource: "subscriptions",
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "desc" }],
    meta: { depth: 1 },
  });

  const { result: plansResult } = useList<Plan>({
    resource: "plans",
    pagination: { pageSize: 50 },
    sorters: [{ field: "sortOrder", order: "asc" }],
  });

  const { result: teamsResult } = useList<Team>({
    resource: "teams",
    pagination: { pageSize: 200 },
    sorters: [{ field: "name", order: "asc" }],
  });

  const { mutateAsync: create, mutation: createMutation } = useCreate();
  const { mutateAsync: update, mutation: updateMutation } = useUpdate();

  const subscriptions = useMemo(() => result?.data ?? [], [result]);
  const plans = plansResult?.data ?? [];
  const teams = teamsResult?.data ?? [];

  const grant = async () => {
    if (!teamId || !planId) {
      toast.error("Pick a space and a plan.");
      return;
    }

    // The DB allows exactly one live row per team, so an existing grant has to
    // be updated in place rather than inserted alongside.
    const existing = subscriptions.find(
      (s) =>
        String((s.team as Team)?.id ?? s.team) === teamId &&
        isLiveSubscriptionStatus(s.status),
    );

    const values = {
      team: Number(teamId),
      plan: Number(planId),
      status: "active",
      source: "comp" as const,
      currentPeriodEnd: periodEnd ? dayjs(periodEnd).endOf("day").toISOString() : null,
      note: note || undefined,
    };

    try {
      if (existing) {
        await update({
          resource: "subscriptions",
          id: existing.id,
          values,
          successNotification: false,
          errorNotification: false,
        });
        toast.success("Existing subscription moved to the new plan.");
      } else {
        await create({
          resource: "subscriptions",
          values,
          successNotification: false,
          errorNotification: false,
        });
        toast.success("Subscription granted.");
      }
      setGranting(false);
      setTeamId("");
      setPlanId("");
      setPeriodEnd("");
      setNote("");
      await refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not grant that subscription.",
      );
    }
  };

  const cancel = async (subscription: Subscription) => {
    try {
      await update({
        resource: "subscriptions",
        id: subscription.id,
        values: { status: "canceled" },
        successNotification: false,
        errorNotification: false,
      });
      toast.success("Subscription canceled — the team falls back to the free plan.");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel that.");
    }
  };

  const busy = createMutation.isPending || updateMutation.isPending;

  return (
    <ListView>
      <ListViewHeader title="Subscriptions" />

      <div className="px-11 pb-4 flex items-center gap-2">
        <Button size="sm" onClick={() => setGranting(true)}>
          <PlusIcon className="size-4" /> Grant a plan
        </Button>
        <div className="grow" />
        <Button size="sm" variant="ghost" asChild>
          <Link href="/admin/orders">Orders</Link>
        </Button>
      </div>

      <div className="px-11 pb-12">
        {isFetched && subscriptions.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No subscriptions yet</EmptyTitle>
              <EmptyDescription>
                Every team without one is on the default free plan. Marking an
                order paid creates the first.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Space</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Seats</TableHead>
                  <TableHead>Active until</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscriptions.map((subscription) => {
                  const live = isLiveSubscriptionStatus(subscription.status);
                  return (
                    <TableRow key={subscription.id}>
                      <TableCell>{relationLabelOrDash(subscription.team)}</TableCell>
                      <TableCell>{relationLabelOrDash(subscription.plan)}</TableCell>
                      <TableCell>
                        <Badge variant={live ? "default" : "outline"}>
                          {SUBSCRIPTION_STATUS_LABELS[subscription.status] ??
                            subscription.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {subscription.seats ??
                          (subscription.plan as Plan)?.features?.seats ??
                          1}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {subscription.currentPeriodEnd
                          ? dayjs(subscription.currentPeriodEnd).format("D MMM YYYY")
                          : "Perpetual"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {subscription.source}
                      </TableCell>
                      <TableCell className="text-right">
                        {live && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => cancel(subscription)}
                          >
                            Cancel
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={granting} onOpenChange={setGranting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant a plan</DialogTitle>
            <DialogDescription>
              Use this for comps, partners and migrations. For a real payment,
              mark the order paid instead — that keeps the ledger complete.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Space</Label>
              <Select value={teamId} onValueChange={setTeamId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a space" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={String(team.id)}>
                      {team.name}
                      {team.isPersonal ? " (personal)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Plan</Label>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a plan" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={String(plan.id)}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="periodEnd">Active until</Label>
              <Input
                id="periodEnd"
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave empty for a perpetual grant. A past date reads as expired
                the moment it is checked.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="grantNote">Why</Label>
              <Textarea
                id="grantNote"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Launch partner, agreed with… "
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setGranting(false)}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={grant}>
              {busy ? "Granting…" : "Grant"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListView>
  );
}
