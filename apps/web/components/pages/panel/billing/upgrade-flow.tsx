"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useCustom, useCustomMutation, useList } from "@refinedev/core";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  InfinityIcon,
  XIcon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { useSpace } from "@/components/providers/space-provider";
import type { Plan } from "@/components/providers/payload-types";
import {
  formatPrice,
  planIntervalLabel,
  planKindOf,
  spaceKindOf,
} from "@/components/constants";
import { PendingOrderNotice } from "./pending-order-notice";
import { TransferInstructions } from "./transfer-instructions";
import {
  orderConflictFrom,
  type EntitlementsResponse,
  type OrderSummary,
} from "./types";

type Step = "plan" | "review" | "transfer";

const STEPS: { id: Step; label: string }[] = [
  { id: "plan", label: "Choose a plan" },
  { id: "review", label: "Review" },
  { id: "transfer", label: "Pay" },
];

/** `null` on a limit means unlimited — rendered as a symbol, never as "0". */
const limitLabel = (value: number | null, unit?: string) =>
  value == null ? null : `${value}${unit ? ` ${unit}` : ""}`;

/**
 * The upgrade flow, full screen.
 *
 * Deliberately its own page rather than a card on `/billing`: paying by bank
 * transfer means the customer has to leave with an order number and an amount
 * they actually noted down, and the previous inline version buried that in a
 * dialog on a page full of other controls. Three steps, one decision each.
 *
 * **An existing open order replaces step one entirely.** The rule that a space
 * may hold one order at a time is enforced by the API, but a customer should meet
 * it as a reminder with two exits — wait, or withdraw — not as a failed submit.
 * The 409 handler below is the backstop for the stale-tab case only.
 */
export function UpgradeFlow() {
  const searchParams = useSearchParams();
  const presetPlan = searchParams.get("plan");

  const { activeTeam, activeTeamId } = useSpace();

  const [step, setStep] = useState<Step>("plan");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [conflict, setConflict] = useState<OrderSummary | null>(null);

  const { result: entitlementsResult, query: entitlementsQuery } =
    useCustom<EntitlementsResponse>({
      url: `/teams/${activeTeamId}/entitlements`,
      method: "get",
      queryOptions: { enabled: activeTeamId != null },
    });

  const { result: plansResult, query: plansQuery } = useList<Plan>({
    resource: "plans",
    pagination: { pageSize: 20 },
    sorters: [{ field: "sortOrder", order: "asc" }],
  });

  // The up-front check. `pending` is the only open status, and the buyer can read
  // their own team's orders, so this needs no privileged endpoint.
  const { result: openResult, query: openQuery } = useList<OrderSummary>({
    resource: "orders",
    pagination: { pageSize: 1 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: activeTeamId
      ? [
          { field: "team", operator: "eq", value: activeTeamId },
          { field: "status", operator: "eq", value: "pending" },
        ]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: { depth: 1 },
  });

  const { mutateAsync: requestOrder, mutation: requestMutation } =
    useCustomMutation<OrderSummary>();

  const entitlements = entitlementsResult?.data?.entitlements;
  const plans = plansResult?.data ?? [];
  const openOrder = conflict ?? (openResult?.data?.[0] as OrderSummary | undefined) ?? null;

  const loading =
    entitlementsQuery.isLoading || plansQuery.isLoading || openQuery.isLoading;

  /**
   * The active space's kind, from the entitlements response rather than
   * `useSpace().activeTeam`.
   *
   * `activeTeam` is `null` until `/teams/mine` resolves, so coercing its
   * `isPersonal` would read "shared" for a beat and flash team plans into a
   * personal space's picker. This response is fetched for the same team and is
   * already behind the `loading` gate below.
   */
  const spaceKind = entitlementsResult?.data
    ? spaceKindOf(entitlementsResult.data.isPersonal)
    : null;

  /** Everything on sale for this space, before the kind rule. */
  const onSale = useMemo(
    () =>
      plans.filter(
        (plan) =>
          plan.isActive !== false &&
          (plan.priceCents ?? 0) > 0 &&
          plan.id !== entitlements?.planId,
      ),
    [plans, entitlements?.planId],
  );

  // A personal space is one member by construction, so a team plan bought here
  // is capacity that can never be filled. The rule is met as a shorter list
  // rather than a failed submit — the same shape as the open-order check.
  const purchasable = useMemo(
    () =>
      spaceKind == null
        ? onSale
        : onSale.filter((plan) => planKindOf(plan) === spaceKind),
    [onSale, spaceKind],
  );

  /**
   * They followed a pricing CTA for a plan this space cannot hold.
   *
   * Without this the preselect just resolves to `null`, leaving them on a list
   * that does not contain the thing they clicked and no way to tell why.
   */
  const presetWrongKind = useMemo(() => {
    if (!presetPlan || spaceKind == null) return null;
    const target = plans.find((p) => p.slug === presetPlan);
    if (!target || planKindOf(target) === spaceKind) return null;
    return target;
  }, [presetPlan, plans, spaceKind]);

  // Honour `?plan=agency` from a pricing-page CTA once the list has loaded.
  const effectiveSelectedId = useMemo(() => {
    if (selectedId != null) return selectedId;
    if (!presetPlan) return null;
    return purchasable.find((p) => p.slug === presetPlan)?.id ?? null;
  }, [selectedId, presetPlan, purchasable]);

  const selected = purchasable.find((p) => p.id === effectiveSelectedId) ?? null;

  const submit = async () => {
    if (!selected) return;
    try {
      const res = await requestOrder({
        method: "post",
        url: "/orders/request",
        values: {
          type: "subscription",
          planId: selected.id,
          teamId: activeTeamId,
        },
        successNotification: false,
        errorNotification: false,
      });
      setOrder(res.data);
      setStep("transfer");
    } catch (err) {
      // The backstop: another tab, or another member of the team, opened an order
      // between this page loading and this click. Show the same reminder screen the
      // up-front check would have shown rather than a raw error.
      const conflict = orderConflictFrom(err);
      if (conflict) {
        setConflict(conflict.order);
        setStep("plan");
        toast.info(
          conflict.isSameRequest
            ? "You already requested this plan."
            : "You already have an order awaiting payment.",
        );
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Could not start that order.",
      );
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="flex min-h-svh flex-col">
      {/* Top bar — a logo, where you are, and one way out. */}
      <header className="flex h-16 shrink-0 items-center gap-4 border-b px-4 sm:px-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="Undangon" className="h-7 w-auto shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">Upgrade</p>
          <p className="text-muted-foreground truncate text-xs">
            {activeTeam?.name ?? "Your space"}
          </p>
        </div>

        <ol className="hidden shrink-0 items-center gap-2 lg:flex">
          {STEPS.map((s, i) => {
            const state = i < stepIndex ? "done" : i === stepIndex ? "current" : "todo";
            return (
              <li key={s.id} className="flex shrink-0 items-center gap-2">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    state === "done"
                      ? "bg-primary text-primary-foreground"
                      : state === "current"
                        ? "border-primary text-primary border-2"
                        : "border-muted-foreground/30 text-muted-foreground border"
                  }`}
                >
                  {state === "done" ? <CheckIcon className="size-3.5" /> : i + 1}
                </span>
                <span
                  className={`text-xs whitespace-nowrap ${
                    state === "todo" ? "text-muted-foreground" : "font-medium"
                  }`}
                >
                  {s.label}
                </span>
                {i < STEPS.length - 1 && (
                  <Separator className="ml-1 w-6" orientation="horizontal" />
                )}
              </li>
            );
          })}
        </ol>

        <Button asChild variant="ghost" size="icon" aria-label="Close">
          <Link href="/billing">
            <XIcon />
          </Link>
        </Button>
      </header>

      <main className="flex flex-1 justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-3xl">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : openOrder && step !== "transfer" ? (
            /* The up-front reminder. Nothing else is offered until it is resolved. */
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold">One thing first</h1>
                <p className="text-muted-foreground mt-1">
                  This space has an order in flight.
                </p>
              </div>
              <PendingOrderNotice
                order={openOrder}
                detailsHref="/billing"
                onCanceled={() => {
                  setConflict(null);
                  openQuery.refetch();
                }}
              />
            </div>
          ) : step === "plan" ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold">Choose a plan</h1>
                <p className="text-muted-foreground mt-1">
                  You are on{" "}
                  <span className="text-foreground font-medium">
                    {entitlements?.planName}
                  </span>
                  . Pick what you want instead — you will see the price before
                  anything is recorded.
                </p>
                {/* Names the category, so a shorter list than the pricing page
                    reads as deliberate rather than as something missing. */}
                {spaceKind && (
                  <p className="text-muted-foreground mt-1 text-sm">
                    {spaceKind === "individual"
                      ? "These are the plans for a personal space — one person, one seat."
                      : `These are the team plans, for ${activeTeam?.name ?? "this shared space"}.`}
                  </p>
                )}
              </div>

              {presetWrongKind && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                  <span className="font-medium">{presetWrongKind.name}</span>{" "}
                  {spaceKind === "individual" ? (
                    <>
                      runs on a shared team, not on a personal space.{" "}
                      <Link href="/teams" className="underline">
                        Create a team
                      </Link>{" "}
                      to buy it, or pick one of the plans below.
                    </>
                  ) : (
                    <>
                      is an individual plan and cannot cover a shared team. Pick
                      one of the team plans below, or switch to your personal
                      space to buy it there.
                    </>
                  )}
                </p>
              )}

              {purchasable.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-muted-foreground">
                    {onSale.length === 0
                      ? "There is nothing to upgrade to right now."
                      : spaceKind === "individual"
                        ? "You are on the highest plan a personal space can hold. Working with other people means a shared team, which runs on its own plan and its own bill."
                        : "You are on the highest team plan. To fit more people on it, add seats rather than changing plan."}
                  </p>
                  {/* The exit. Someone already on the top plan for their space is
                      the readiest to spend more; without a route onward this
                      screen is where that stops. */}
                  {onSale.length > 0 && (
                    <Button asChild variant="outline">
                      <Link
                        href={
                          spaceKind === "individual"
                            ? "/teams"
                            : `/teams/edit/${activeTeamId}`
                        }
                      >
                        {spaceKind === "individual"
                          ? "Create a team"
                          : "Manage this team"}
                      </Link>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {purchasable.map((plan) => {
                    const active = plan.id === effectiveSelectedId;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedId(plan.id)}
                        aria-pressed={active}
                        className={`w-full rounded-xl border p-5 text-left transition ${
                          active
                            ? "border-primary ring-primary/30 ring-2"
                            : "hover:border-muted-foreground/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="flex items-center gap-2 font-medium">
                            {plan.name}
                            {/*
                             * The term, beside the name rather than only beside
                             * the price. A tier is sold on two terms under one
                             * name, so without this the list shows two rows
                             * reading "Profesional" told apart by a suffix on
                             * the far side of the row — on a paid decision.
                             */}
                            <Badge variant="outline" className="font-normal">
                              {planIntervalLabel(plan.interval)}
                            </Badge>
                            {plan.badge && (
                              <Badge variant="secondary">{plan.badge}</Badge>
                            )}
                          </span>
                          <span className="text-lg font-semibold">
                            {formatPrice(plan.priceCents, plan.currency ?? "IDR")}
                            <span className="text-muted-foreground ml-1 text-xs font-normal">
                              {planIntervalLabel(plan.interval)}
                            </span>
                          </span>
                        </div>
                        {plan.tagline && (
                          <p className="text-muted-foreground mt-1 text-sm">
                            {plan.tagline}
                          </p>
                        )}
                        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                          <Limit
                            label="invitations"
                            value={plan.features?.maxInvitations ?? null}
                          />
                          <Limit
                            label="templates"
                            value={plan.features?.maxTemplates ?? null}
                          />
                          <Limit
                            label="storage"
                            value={plan.features?.storageMb ?? null}
                            unit="MB"
                          />
                          {plan.features?.removeWatermark && (
                            <li className="text-muted-foreground">No badge</li>
                          )}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-between">
                <Button asChild variant="ghost">
                  <Link href="/billing">
                    <ArrowLeftIcon /> Back to billing
                  </Link>
                </Button>
                <Button disabled={!selected} onClick={() => setStep("review")}>
                  Continue <ArrowRightIcon />
                </Button>
              </div>
            </div>
          ) : step === "review" && selected ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold">Review</h1>
                <p className="text-muted-foreground mt-1">
                  Nothing is charged here — the next screen gives you an order
                  number to transfer against.
                </p>
              </div>

              <div className="rounded-xl border p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium">{selected.name}</p>
                    {selected.tagline && (
                      <p className="text-muted-foreground text-sm">
                        {selected.tagline}
                      </p>
                    )}
                  </div>
                  <p className="text-2xl font-semibold">
                    {formatPrice(selected.priceCents, selected.currency ?? "IDR")}
                    <span className="text-muted-foreground ml-1 text-xs font-normal">
                      {planIntervalLabel(selected.interval)}
                    </span>
                  </p>
                </div>

                <Separator className="my-4" />

                <p className="mb-3 text-sm font-medium">What changes</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-muted-foreground text-left text-xs">
                        <th className="pb-2 font-normal">Limit</th>
                        <th className="pb-2 font-normal">
                          Now ({entitlements?.planName})
                        </th>
                        <th className="pb-2 font-normal">{selected.name}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <CompareRow
                        label="Invitations"
                        from={entitlements?.maxInvitations ?? null}
                        to={selected.features?.maxInvitations ?? null}
                      />
                      <CompareRow
                        label="Templates"
                        from={entitlements?.maxTemplates ?? null}
                        to={selected.features?.maxTemplates ?? null}
                      />
                      <CompareRow
                        label="Storage"
                        from={entitlements?.storageMb ?? null}
                        to={selected.features?.storageMb ?? null}
                        unit="MB"
                      />
                      <CompareRow
                        label="Members"
                        from={entitlements?.seats ?? 1}
                        to={selected.features?.seats ?? 1}
                      />
                      <tr className="border-t">
                        <td className="py-2">Undangon badge</td>
                        <td className="py-2">
                          {entitlements?.removeWatermark ? "Hidden" : "Shown"}
                        </td>
                        <td className="py-2 font-medium">
                          {selected.features?.removeWatermark ? "Hidden" : "Shown"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <ul className="text-muted-foreground space-y-1.5 text-sm">
                <li>· No card is stored, and nothing renews automatically.</li>
                <li>
                  · The plan activates once we confirm your transfer — usually
                  within one business day.
                </li>
                <li>
                  · Applies to{" "}
                  <span className="text-foreground font-medium">
                    {activeTeam?.name ?? "this space"}
                  </span>{" "}
                  only.
                </li>
              </ul>

              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep("plan")}>
                  <ArrowLeftIcon /> Change plan
                </Button>
                <Button disabled={requestMutation.isPending} onClick={submit}>
                  {requestMutation.isPending
                    ? "Recording…"
                    : "Confirm and get payment details"}
                </Button>
              </div>
            </div>
          ) : step === "transfer" && order ? (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold">Almost there</h1>
                <p className="text-muted-foreground mt-1">
                  Your order is recorded. Transfer the amount below and we will
                  activate the plan.
                </p>
              </div>

              <TransferInstructions order={order} />

              <div className="flex justify-end">
                <Button asChild>
                  <Link href="/billing">Done — back to billing</Link>
                </Button>
              </div>
            </div>
          ) : (
            /* Reachable only by landing on a step whose data went away. */
            <div className="space-y-4">
              <p className="text-muted-foreground">
                That step is no longer available.
              </p>
              <Button onClick={() => setStep("plan")}>Start again</Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Limit({
  label,
  value,
  unit,
}: {
  label: string;
  value: number | null;
  unit?: string;
}) {
  return (
    <li className="text-muted-foreground">
      {value == null ? "Unlimited" : limitLabel(value, unit)} {label}
    </li>
  );
}

function CompareRow({
  label,
  from,
  to,
  unit,
}: {
  label: string;
  from: number | null;
  to: number | null;
  unit?: string;
}) {
  const render = (value: number | null) =>
    value == null ? (
      <span className="inline-flex items-center gap-1">
        <InfinityIcon className="size-3.5" /> Unlimited
      </span>
    ) : (
      limitLabel(value, unit)
    );

  return (
    <tr className="border-t">
      <td className="py-2">{label}</td>
      <td className="text-muted-foreground py-2">{render(from)}</td>
      <td className="py-2 font-medium">{render(to)}</td>
    </tr>
  );
}
