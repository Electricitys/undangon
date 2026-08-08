"use client";

import { FC } from "react";

type UsageMeterProps = {
  label: string;
  used: number;
  /** `null` means unlimited — the bar is replaced by a plain count. */
  limit: number | null;
  unit?: string;
};

const pct = (used: number, limit: number): number =>
  limit <= 0 ? 100 : Math.min(100, Math.round((used / limit) * 100));

/**
 * One plan limit and what has been used against it.
 *
 * Built from divs rather than a `Progress` primitive because `@repo/ui` has no
 * progress component, and a meter that colours by pressure needs a threshold
 * anyway — so there is nothing to reuse yet. If a third surface needs this,
 * promote it to `packages/ui`.
 */
export const UsageMeter: FC<UsageMeterProps> = ({ label, used, limit, unit }) => {
  const unlimited = limit == null;
  const percentage = unlimited ? 0 : pct(used, limit);
  const atLimit = !unlimited && used >= limit;
  const nearLimit = !unlimited && !atLimit && percentage >= 80;

  const barColor = atLimit
    ? "bg-destructive"
    : nearLimit
      ? "bg-amber-500"
      : "bg-primary";

  const suffix = unit ? ` ${unit}` : "";

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className="text-sm font-medium">{label}</span>
        <span
          className={`text-xs tabular-nums ${
            atLimit ? "text-destructive font-medium" : "text-muted-foreground"
          }`}
        >
          {unlimited
            ? `${used}${suffix} · unlimited`
            : `${used}${suffix} / ${limit}${suffix}`}
        </span>
      </div>
      <div
        className="h-2 w-full rounded-full bg-muted overflow-hidden"
        role="progressbar"
        aria-label={label}
        aria-valuenow={used}
        aria-valuemin={0}
        {...(unlimited ? {} : { "aria-valuemax": limit })}
      >
        {/* An unlimited plan gets a flat, unfilled track — a full bar would read
            as "you are out", and an empty one as "you have nothing". */}
        {!unlimited && (
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${percentage}%` }}
          />
        )}
      </div>
    </div>
  );
};
