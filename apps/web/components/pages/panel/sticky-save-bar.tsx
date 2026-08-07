"use client";

import { FC } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";

type StickySaveBarProps = {
  /** `formState.isDirty` — the bar only exists when there is something to save. */
  dirty: boolean;
  saving?: boolean;
  onDiscard: () => void;
  className?: string;
};

/**
 * The save affordance for the edit forms.
 *
 * Replaces a pair of buttons that sat at the bottom of a scrolling form, where
 * Save was always enabled (so it was never clear whether anything had changed)
 * and Cancel had no handler at all. Appearing only when the form is dirty makes
 * "is there unsaved work?" answerable at a glance, which is the same question
 * the navigation guard asks.
 */
export const StickySaveBar: FC<StickySaveBarProps> = ({
  dirty,
  saving,
  onDiscard,
  className,
}) => {
  if (!dirty) return null;

  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 -mx-1 mt-2 flex flex-wrap items-center justify-between gap-3",
        "rounded-lg border bg-background/95 px-4 py-3 shadow-lg backdrop-blur",
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">You have unsaved changes.</p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onDiscard} disabled={saving}>
          Discard
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </div>
  );
};
