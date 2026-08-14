"use client";

import { FC, useMemo, useState } from "react";
import { useCustomMutation, useDelete, useList, useUpdate } from "@refinedev/core";
import { toast } from "sonner";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  TrashIcon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Label } from "@repo/ui/components/ui/label";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Switch } from "@repo/ui/components/ui/switch";
import { cn } from "@repo/ui/lib/utils";
import { errorMessage } from "@/components/pages/panel/guests/guest-form-dialog";
import type { Wish } from "@/components/providers/payload-types";

type Filter = "all" | "visible" | "declared" | "review" | "hidden";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "visible", label: "On the page" },
  { value: "declared", label: "Attendance only" },
  { value: "review", label: "Needs review" },
  { value: "hidden", label: "Hidden" },
];

const ATTENDANCE_LABELS: Record<string, string> = {
  attending: "Hadir",
  not_attending: "Tidak Hadir",
  maybe: "Mungkin",
  unknown: "",
};

/**
 * A row with no message is not a wish — it is somebody who opened the invitation
 * from the plain shared link and answered *Hadir* or *Tidak Hadir* on the RSVP
 * block. Those rows live in this table but never appear on the page.
 */
const isDeclaration = (wish: Wish) => !wish.message;

/**
 * Moderating the wishes wall.
 *
 * Two things a host can do, and one they deliberately cannot:
 *
 * - **Hide / unhide.** Post-moderation — a wish is on the page the moment it is
 *   sent, because a wall that fills up slowly behind an approval queue does not
 *   do the job it exists for.
 * - **Delete.** For the ones that should not merely be off the page.
 * - **Not edit.** There is no way to change the words, and that is enforced by
 *   field access on the collection rather than by this component simply not
 *   offering it. Rewriting somebody's message while keeping their name on it is
 *   forgery, not moderation.
 *
 * *Needs review* is not a third status. It is `hidden` with `hiddenReason: 'link'`
 * — a wish the link guard quarantined on arrival — so the public query stays the
 * single condition `status === 'visible'` and never has to learn about triage.
 *
 * ## Two row shapes arrive here
 *
 * *Attendance only* rows have **no message**: somebody opened the invitation from
 * the plain shared link and answered on the RSVP block. They never reach the wall
 * (the public query also requires `message` to exist), so they are counted and
 * filtered separately — "On the page" has to mean what the page actually shows.
 *
 * These are **self-declared and not countable**. The number a host caters against
 * is on the Guests tab, from `guests.rsvp`, and nothing on this tab feeds it.
 */
export const WishesPanel: FC<{
  invitationId: number | string;
  wishesClosed?: boolean | null;
  onInvitationChanged?: () => void;
}> = ({ invitationId, wishesClosed, onInvitationChanged }) => {
  const [filter, setFilter] = useState<Filter>("all");

  const { query, result } = useList<Wish>({
    resource: "wishes",
    filters: [{ field: "invitation", operator: "eq", value: invitationId }],
    pagination: { pageSize: 200 },
    sorters: [{ field: "createdAt", order: "desc" }],
  });

  const { mutateAsync: update } = useUpdate();
  const { mutateAsync: remove } = useDelete();
  const { mutateAsync: patchInvitation, mutation: closing } = useCustomMutation();

  const wishes = result?.data ?? [];

  const counts = useMemo(() => {
    let visible = 0;
    let declared = 0;
    let review = 0;
    let hidden = 0;
    for (const wish of wishes) {
      // Counted apart from `visible`, because "On the page" has to mean what the
      // wall actually shows — and the wall filters these out (`message` must
      // exist). Folding them in would report a number a host could disprove by
      // opening their own invitation.
      if (isDeclaration(wish)) declared += 1;
      else if (wish.status === "visible") visible += 1;
      else if (wish.hiddenReason === "link") review += 1;
      else hidden += 1;
    }
    return { visible, declared, review, hidden, total: wishes.length };
  }, [wishes]);

  const visibleRows = useMemo(
    () =>
      wishes.filter((wish) => {
        if (filter === "all") return true;
        if (filter === "declared") return isDeclaration(wish);
        if (isDeclaration(wish)) return false;
        if (filter === "visible") return wish.status === "visible";
        if (filter === "review")
          return wish.status === "hidden" && wish.hiddenReason === "link";
        return wish.status === "hidden" && wish.hiddenReason !== "link";
      }),
    [wishes, filter],
  );

  const setStatus = async (wish: Wish, status: "visible" | "hidden") => {
    try {
      await update({
        resource: "wishes",
        id: wish.id,
        values: { status },
        successNotification: false,
      });
      toast.success(status === "hidden" ? "Wish hidden" : "Wish restored", {
        richColors: true,
      });
      void query.refetch();
    } catch (err) {
      toast.error("Could not update this wish", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  const handleDelete = async (wish: Wish) => {
    try {
      await remove({ resource: "wishes", id: wish.id, successNotification: false });
      toast.success("Wish deleted", { richColors: true });
      void query.refetch();
    } catch (err) {
      toast.error("Could not delete this wish", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  const toggleClosed = async (closed: boolean) => {
    try {
      await patchInvitation({
        method: "patch",
        url: `/invitations/update-invitation/${invitationId}`,
        values: { wishesClosed: closed },
        successNotification: false,
      });
      toast.success(closed ? "Wishes closed" : "Wishes open again", {
        richColors: true,
        description: closed
          ? "Existing wishes stay on the page."
          : "Visitors can leave a wish again.",
      });
      onInvitationChanged?.();
    } catch (err) {
      toast.error("Could not change this", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Wishes", value: counts.total },
          { label: "On the page", value: counts.visible },
          { label: "Attendance only", value: counts.declared },
          { label: "Needs review", value: counts.review },
          { label: "Hidden", value: counts.hidden },
        ].map((tile) => (
          <Card key={tile.label} className="py-0">
            <CardContent className="flex flex-col gap-0.5 p-3">
              <span className="text-xs text-muted-foreground">{tile.label}</span>
              <span className="text-2xl font-semibold tabular-nums">
                {tile.value}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={filter === option.value ? "default" : "outline"}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {counts.review > 0 && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
          {counts.review} wish{counts.review === 1 ? "" : "es"} contained a link and
          {counts.review === 1 ? " was" : " were"} held back automatically. Links
          are how a public wall gets spammed — but a guest sharing their photo
          album trips it too, so nothing is deleted for you.
        </p>
      )}

      {visibleRows.length === 0 ? (
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyTitle>
              {counts.total === 0 ? "No wishes yet" : "Nothing matches that filter"}
            </EmptyTitle>
            <EmptyDescription>
              {counts.total === 0
                ? "Place the Ucapan & Doa block in the editor and publish — anyone with the link can leave a wish, no guest list needed."
                : "Try another filter."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-2">
          {visibleRows.map((wish) => {
            const hidden = wish.status === "hidden";
            const flagged = hidden && wish.hiddenReason === "link";

            return (
              <Card
                key={wish.id}
                data-testid="wish-row"
                className={cn("py-0", hidden && "opacity-70")}
              >
                <CardContent className="flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{wish.name}</span>
                    {wish.guest && <Badge variant="secondary">Tamu undangan</Badge>}
                    {ATTENDANCE_LABELS[wish.attendance ?? "unknown"] && (
                      <Badge variant="outline">
                        {ATTENDANCE_LABELS[wish.attendance ?? "unknown"]}
                      </Badge>
                    )}
                    {flagged && <Badge variant="outline">Contains a link</Badge>}
                    {hidden && !flagged && <Badge variant="outline">Hidden</Badge>}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Date(wish.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {/*
                    Rendered as text. It is a string a stranger typed.

                    A declaration has no message, and `null` renders as nothing —
                    so without this branch the card would show an empty paragraph
                    and read like a wish whose text had gone missing. The badge
                    above is the whole content of such a row.
                  */}
                  {wish.message ? (
                    <p className="whitespace-pre-wrap text-sm">{wish.message}</p>
                  ) : (
                    <p className="text-sm italic text-muted-foreground">
                      Konfirmasi kehadiran, tanpa ucapan — dikirim tanpa tautan
                      pribadi.
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-1">
                    {hidden ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setStatus(wish, "visible")}
                      >
                        <EyeIcon /> Show
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setStatus(wish, "hidden")}
                      >
                        <EyeOffIcon /> Hide
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      title="Delete"
                      onClick={() => handleDelete(wish)}
                    >
                      <TrashIcon />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2Icon className="size-4" /> After the event
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="wishes-closed">Stop accepting new wishes</Label>
            <p className="text-sm text-muted-foreground">
              An invitation stays up for years, and a public form on it is a
              standing invitation to spam long after anyone is reading. Existing
              wishes stay on the page.
            </p>
          </div>
          <Switch
            id="wishes-closed"
            checked={Boolean(wishesClosed)}
            disabled={closing.isPending}
            onCheckedChange={(checked) => void toggleClosed(checked)}
          />
        </CardContent>
      </Card>
    </div>
  );
};
