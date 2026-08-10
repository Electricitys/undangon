"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { CoinsIcon, InfoIcon } from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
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
import { useSpace } from "@/components/providers/space-provider";
import { formatPrice, ORDER_STATUS_LABELS, orderStatusVariant } from "@/components/constants";
import type { Order, Template } from "@/components/providers/payload-types";
import { relationLabelOrDash } from "@/components/pages/panel/relation-label";

dayjs.extend(relativeTime);

type Usage = {
  id: number;
  template?: Template | number | null;
  via?: string | null;
  createdAt?: string | null;
};

const VIA_LABEL: Record<string, string> = {
  free: "Free",
  plan: "With a plan",
  purchase: "Purchased",
};

/**
 * What this space has earned, and from what.
 *
 * Deliberately a **report, not a wallet.** There are no payouts in the product: no
 * gateway takes money in automatically and nothing sends it out, so a balance with
 * a "withdraw" button would be a promise the system cannot keep. What can be stated
 * truthfully is what was sold and what was used — the two ledgers that a manual
 * payout is reconciled from — so that is exactly what this shows, with the
 * arrangement spelled out rather than implied.
 *
 * Sales come from `orders` where this space is the seller; the amount owed is the
 * `sellerNetCents` frozen onto each order at purchase time, so changing the
 * platform's share never re-prices a sale already made. Usage comes from
 * `template-usages` and `block-usages`, which are the only record of *which*
 * entitlement justified a use and therefore the only basis for royalties on
 * plan-included items.
 *
 * All three sellable kinds land in the same two ledgers, so this page does not
 * fork by kind — it filters `orders` on the purchase types and unions the two
 * usage tables. That is deliberate: a designer wants to know what they earned,
 * not which table it came out of.
 */
export default function StudioEarningsPage() {
  useDocumentTitle("Earnings · Studio");

  const { activeTeam, activeTeamId } = useSpace();

  const { result: salesResult } = useList<Order>({
    resource: "orders",
    pagination: { pageSize: 100 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: activeTeamId
      ? [
          { field: "sellerTeam", operator: "eq", value: activeTeamId },
          {
            field: "type",
            operator: "in",
            value: ["template_purchase", "block_purchase", "block_pack_purchase"],
          },
        ]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: { depth: 1 },
  });

  const { result: usageResult } = useList<Usage>({
    resource: "template-usages",
    pagination: { pageSize: 100 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: activeTeamId
      ? [{ field: "designerTeam", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: { depth: 1 },
  });

  const { result: blockUsageResult } = useList<Usage>({
    resource: "block-usages",
    pagination: { pageSize: 100 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: activeTeamId
      ? [{ field: "designerTeam", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: { depth: 1 },
  });

  const sales = salesResult?.data ?? [];
  // Unioned rather than shown separately: both tables record the same fact — a
  // plan-included use that a royalty is owed on — and splitting them would ask a
  // designer to add two numbers the platform should have added.
  const usages = useMemo(
    () => [...(usageResult?.data ?? []), ...(blockUsageResult?.data ?? [])],
    [usageResult?.data, blockUsageResult?.data],
  );

  const totals = useMemo(() => {
    const paid = sales.filter((sale) => sale.status === "paid");
    return {
      settled: paid.reduce((sum, sale) => sum + (sale.sellerNetCents ?? 0), 0),
      // "Awaiting payment" is not money — it is a customer who said they would pay.
      pending: sales
        .filter((sale) => sale.status === "pending")
        .reduce((sum, sale) => sum + (sale.sellerNetCents ?? 0), 0),
      salesCount: paid.length,
      planUses: usages.filter((usage) => usage.via === "plan").length,
    };
  }, [sales, usages]);

  return (
    <ListView>
      <ListViewHeader title="Earnings" />

      <div className="max-w-5xl space-y-6 px-11 pb-12">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Earned, confirmed</CardDescription>
              <CardTitle className="text-2xl">{formatPrice(totals.settled)}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-xs">
                {totals.salesCount} sale{totals.salesCount === 1 ? "" : "s"} where the
                payment has been confirmed.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Awaiting payment</CardDescription>
              <CardTitle className="text-2xl">{formatPrice(totals.pending)}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-xs">
                Ordered but not yet transferred. Not yours until it lands.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Plan-included uses</CardDescription>
              <CardTitle className="text-2xl">{totals.planUses}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground text-xs">
                Times a subscriber used one of your included templates.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* The honest caveat, stated once and prominently. */}
        <div className="flex items-start gap-3 rounded-lg border p-4">
          <InfoIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          <div className="text-sm">
            <p className="font-medium">How you get paid</p>
            <p className="text-muted-foreground mt-1">
              Payouts are arranged by hand — there is no automatic transfer yet, and no
              balance you can withdraw from this page. This is the record we reconcile
              against. Royalties for plan-included uses are not yet priced per use; the
              count above is what that will be based on.
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CoinsIcon className="text-muted-foreground size-4" />
              Sales
            </CardTitle>
            <CardDescription>
              Every purchase of a template owned by{" "}
              {activeTeam?.name ?? "this space"}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sales.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No sales yet</EmptyTitle>
                  <EmptyDescription>
                    List a template at a price and it will show up here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Template</TableHead>
                    <TableHead className="text-right">Sale</TableHead>
                    <TableHead className="text-right">Your share</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sales.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="font-mono text-xs">
                        {sale.orderNumber}
                      </TableCell>
                      <TableCell>{relationLabelOrDash(sale.template)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPrice(sale.amountCents, sale.currency ?? "IDR")}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatPrice(sale.sellerNetCents, sale.currency ?? "IDR")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={orderStatusVariant(sale.status)}>
                          {ORDER_STATUS_LABELS[sale.status] ?? sale.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {sale.createdAt ? dayjs(sale.createdAt).fromNow() : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Template usage</CardTitle>
            <CardDescription>
              Every invitation started from one of your templates, and which
              entitlement allowed it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usages.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>Nobody has used your templates yet</EmptyTitle>
                  <EmptyDescription>
                    Publish one to the{" "}
                    <Link href="/templates" className="underline">
                      marketplace
                    </Link>{" "}
                    to get started.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Template</TableHead>
                    <TableHead>Allowed by</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usages.map((usage) => (
                    <TableRow key={usage.id}>
                      <TableCell>{relationLabelOrDash(usage.template)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {VIA_LABEL[usage.via ?? "free"] ?? usage.via}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {usage.createdAt ? dayjs(usage.createdAt).fromNow() : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/templates">My templates</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/marketplace" target="_blank">
              View the marketplace
            </Link>
          </Button>
        </div>
      </div>
    </ListView>
  );
}
