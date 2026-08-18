"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useCustom, useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  CreditCardIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Separator } from "@repo/ui/components/ui/separator";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/ui/table";
import {
  GeneralView,
  GeneralViewHeader,
} from "@/components/refine-ui/views/general-view";
import { useSpace } from "@/components/providers/space-provider";
import type { Order, Plan } from "@/components/providers/payload-types";
import {
  formatPrice,
  ORDER_STATUS_LABELS,
  orderStatusVariant,
  planIntervalLabel,
  planKindOf,
  spaceKindOf,
  SUBSCRIPTION_STATUS_LABELS,
} from "@/components/constants";
import { UsageMeter } from "@/components/pages/panel/billing/usage-meter";
import { PendingOrderNotice } from "@/components/pages/panel/billing/pending-order-notice";
import {
  isFreeTier,
  type EntitlementsResponse,
  type OrderSummary,
} from "@/components/pages/panel/billing/types";

dayjs.extend(relativeTime);

/**
 * Billing for the **active space**.
 *
 * The billable subject is the team, not the user — a personal space is a real
 * team, so one page serves both cases and the space switcher decides which
 * account is being managed. That is why the header names the space: a user with
 * a personal plan and a shared team on Studio has two bills, and confusing them
 * would be the first support ticket.
 *
 * There is no payment gateway. `Request upgrade` records a pending order and
 * hands back transfer instructions; an operator confirms it. Nothing on this
 * page can grant an entitlement.
 */
export default function BillingPage() {
  useDocumentTitle("Billing");

  const { activeTeam, activeTeamId } = useSpace();

  const {
    result: entitlementsResult,
    query: { isLoading: entitlementsLoading, refetch: refetchEntitlements },
  } = useCustom<EntitlementsResponse>({
    url: `/teams/${activeTeamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: activeTeamId != null },
  });

  const { result: plansResult } = useList<Plan>({
    resource: "plans",
    pagination: { pageSize: 20 },
    sorters: [{ field: "sortOrder", order: "asc" }],
  });

  const {
    result: ordersResult,
    query: { refetch: refetchOrders },
  } = useList<Order>({
    resource: "orders",
    pagination: { pageSize: 20 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: activeTeamId
      ? [{ field: "team", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: { depth: 1 },
  });

  // `useCustom` wraps the handler's body in `{ data }` — same shape
  // `space-provider.tsx` unwraps for `/teams/mine`.
  const billing = entitlementsResult?.data;
  const entitlements = billing?.entitlements;
  const usage = billing?.usage;
  const plans = plansResult?.data ?? [];
  const orders = ordersResult?.data ?? [];
  // Derived from the history list rather than fetched again — `pending` is the
  // only open status, and this page already has every order for the space.
  const openOrder =
    (orders.find((order) => order.status === "pending") as OrderSummary | undefined) ??
    null;

  const currentPlanId = entitlements?.planId ?? null;

  const spaceKind = billing ? spaceKindOf(billing.isPersonal) : null;

  // Must agree with `upgrade-flow.tsx`: this card's count is a promise about what
  // the next screen contains. It previously filtered on neither price nor kind,
  // so it counted the free tier as something to "upgrade" to.
  const upgradeablePlans = useMemo(
    () =>
      plans.filter(
        (plan) =>
          plan.isActive !== false &&
          (plan.priceCents ?? 0) > 0 &&
          plan.id !== currentPlanId &&
          (spaceKind == null || planKindOf(plan) === spaceKind),
      ),
    [plans, currentPlanId, spaceKind],
  );

  // Surfaced from the active team rather than the entitlement: the grace window
  // lives on the team, because it has to outlive the subscription that ended.
  const graceUntil =
    activeTeam?.seatGraceUntil && new Date(activeTeam.seatGraceUntil) > new Date()
      ? activeTeam.seatGraceUntil
      : null;

  const renewal = entitlements?.currentPeriodEnd
    ? dayjs(entitlements.currentPeriodEnd)
    : null;

  return (
    <GeneralView>
      <GeneralViewHeader
        title="Billing"
        enableBackButton={false}
        headerClassName="px-11"
      />

      <div className="px-11 pb-12 space-y-6 max-w-5xl">
        {/* Current plan ------------------------------------------------- */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CreditCardIcon className="size-4 text-muted-foreground" />
                  {entitlementsLoading ? (
                    <Skeleton className="h-5 w-32" />
                  ) : (
                    entitlements?.planName
                  )}
                </CardTitle>
                <CardDescription>
                  Plan for{" "}
                  <span className="font-medium text-foreground">
                    {activeTeam?.isPersonal
                      ? "your personal space"
                      : (activeTeam?.name ?? "this space")}
                  </span>
                  {entitlements?.status && (
                    <>
                      {" · "}
                      {SUBSCRIPTION_STATUS_LABELS[entitlements.status] ??
                        entitlements.status}
                    </>
                  )}
                </CardDescription>
              </div>

              {/* No badge until the answer is known — the title beside it shows a
                  skeleton for the same reason. The old inline test defaulted an
                  unloaded space to "Free plan", which flashed a wrong plan at
                  every paying customer. */}
              {entitlements &&
                (isFreeTier(entitlements) ? (
                  <Badge variant="secondary">Free plan</Badge>
                ) : (
                  <Badge>Paid plan</Badge>
                ))}
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {renewal && (
              <p className="text-sm text-muted-foreground">
                Active until{" "}
                <span className="font-medium text-foreground">
                  {renewal.format("D MMMM YYYY")}
                </span>{" "}
                ({renewal.fromNow()}).
              </p>
            )}

            {/* The one warning a team must not miss: people are about to lose the
                ability to edit, and nothing emails them about it. */}
            {graceUntil && (
              <p className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-500" />
                <span>
                  This space is over its seat count. Until{" "}
                  <span className="font-medium">
                    {dayjs(graceUntil).format("D MMMM")}
                  </span>{" "}
                  everyone can still edit; after that, members beyond the limit can
                  read but not change anything.{" "}
                  <Link href="/teams" className="underline">
                    Review the team
                  </Link>{" "}
                  or restore the plan below.
                </span>
              </p>
            )}

            {/* An operator-facing warning, not a user error: it means no plan is
                flagged `isDefault`, so the hardcoded floor is in effect. */}
            {entitlements?.source === "fallback" && (
              <p className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-500">
                <AlertTriangleIcon className="size-4 shrink-0 mt-0.5" />
                No default plan is configured, so built-in free limits apply.
              </p>
            )}

            <Separator />

            {entitlementsLoading || !usage || !entitlements ? (
              <div className="grid gap-5 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                <UsageMeter
                  label="Invitations"
                  used={usage.invitations}
                  limit={entitlements.maxInvitations}
                />
                <UsageMeter
                  label="Templates"
                  used={usage.templates}
                  limit={entitlements.maxTemplates}
                />
                <UsageMeter
                  label="Asset storage"
                  used={usage.storageMb}
                  limit={entitlements.storageMb}
                  unit="MB"
                />
                <UsageMeter
                  label="Members"
                  used={usage.seats}
                  limit={billing?.isPersonal ? 1 : entitlements.seats}
                />
              </div>
            )}

            {entitlements && (
              <>
                <Separator />
                <ul className="grid gap-2 sm:grid-cols-2 text-sm">
                  <IncludedRow
                    label="Published pages without the Undangon badge"
                    included={entitlements.removeWatermark}
                  />
                  <IncludedRow
                    label="Premium marketplace templates"
                    included={entitlements.marketplaceAccess}
                  />
                  <IncludedRow
                    label="Sell your templates"
                    included={entitlements.canSellTemplates}
                  />
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        {/* Upgrade — a hand-off, not a form -------------------------- */}
        {openOrder ? (
          <PendingOrderNotice order={openOrder} onCanceled={() => refetchOrders()} />
        ) : upgradeablePlans.length === 0 ? (
          // Filtering by kind can empty this card, and an empty space where the
          // upgrade used to be is a dead end for the customer most ready to
          // spend. A personal space always has somewhere further to go.
          billing?.isPersonal && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UsersIcon className="text-muted-foreground size-4" />
                  Working with other people?
                </CardTitle>
                <CardDescription>
                  A personal space is one seat. A shared team runs on its own plan
                  and its own bill, and everyone in it sees the same invitations
                  and templates.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline">
                  <Link href="/teams">
                    Create a team <ArrowRightIcon className="size-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )
        ) : (
          upgradeablePlans.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <SparklesIcon className="size-4 text-muted-foreground" />
                  Change plan
                </CardTitle>
                <CardDescription>
                  Paying by transfer means leaving with an order number and an
                  amount, so this opens as its own screen rather than a dialog on
                  top of everything else.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button asChild>
                  <Link href="/billing/upgrade">
                    See plans <ArrowRightIcon className="size-4" />
                  </Link>
                </Button>
                <p className="text-muted-foreground text-xs">
                  {upgradeablePlans.length} plan
                  {upgradeablePlans.length === 1 ? "" : "s"} available · no card
                  stored · nothing renews automatically
                </p>
              </CardContent>
            </Card>
          )
        )}

        {/* Orders ------------------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>Orders</CardTitle>
            <CardDescription>
              Every upgrade request for this space, and where it got to.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No orders yet. Requesting an upgrade above creates one.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>For</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => {
                    const plan = order.plan as Plan | number | null | undefined;
                    return (
                      <TableRow key={order.id}>
                        <TableCell className="font-mono text-xs">
                          {order.orderNumber}
                        </TableCell>
                        <TableCell>
                          {typeof plan === "object" && plan
                            ? plan.name
                            : order.type === "template_purchase"
                              ? "Template purchase"
                              : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPrice(order.amountCents, order.currency ?? "IDR")}
                        </TableCell>
                        <TableCell>
                          <Badge variant={orderStatusVariant(order.status)}>
                            {ORDER_STATUS_LABELS[order.status] ?? order.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {order.createdAt ? dayjs(order.createdAt).fromNow() : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <p className="text-xs text-muted-foreground">
          Questions about an invoice or a refund? See the{" "}
          <Link href="/refund-policy" className="underline hover:text-foreground">
            refund policy
          </Link>
          .
        </p>
      </div>

    </GeneralView>
  );
}

function IncludedRow({ label, included }: { label: string; included: boolean }) {
  return (
    <li
      className={`flex items-start gap-2 ${
        included ? "" : "text-muted-foreground line-through decoration-1"
      }`}
    >
      <CheckIcon
        className={`size-4 shrink-0 mt-0.5 ${
          included ? "text-primary" : "text-muted-foreground/40"
        }`}
      />
      <span>{label}</span>
    </li>
  );
}
