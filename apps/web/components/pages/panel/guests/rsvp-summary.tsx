"use client";

import { FC } from "react";
import { Card, CardContent } from "@repo/ui/components/ui/card";
import { cn } from "@repo/ui/lib/utils";
import type { RsvpTotals } from "./types";

/**
 * The five numbers a host checks, and one they would otherwise work out by hand.
 *
 * `attendingHeads` sums each guest's confirmed party size rather than counting
 * rows, because one row can be a family of five — and the figure that decides
 * catering and seating is people, not invitations. Counting rows would quietly
 * under-order food.
 */
export const RsvpSummary: FC<{ totals: RsvpTotals; showCheckin?: boolean }> = ({
  totals,
  showCheckin,
}) => {
  const tiles: { label: string; value: string | number; hint?: string; tone?: string }[] = [
    { label: "Guests", value: totals.total, hint: `${totals.sent} sent` },
    {
      label: "Attending",
      value: totals.attending,
      hint: `${totals.attendingHeads} people`,
      tone: "text-emerald-600 dark:text-emerald-400",
    },
    { label: "No reply", value: totals.pending },
    { label: "Maybe", value: totals.maybe },
    {
      label: "Not attending",
      value: totals.notAttending,
      tone: "text-muted-foreground",
    },
  ];

  if (showCheckin) {
    tiles.push({ label: "Checked in", value: totals.checkedIn });
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {tiles.map((tile) => (
        <Card key={tile.label} className="py-0">
          <CardContent className="flex flex-col gap-0.5 p-3">
            <span className="text-xs text-muted-foreground">{tile.label}</span>
            <span className={cn("text-2xl font-semibold tabular-nums", tile.tone)}>
              {tile.value}
            </span>
            {tile.hint && (
              <span className="text-xs text-muted-foreground">{tile.hint}</span>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
