"use client";

import { FC, useMemo, useState } from "react";
import Link from "next/link";
import { useCustom, useCustomMutation, useList } from "@refinedev/core";
import { toast } from "sonner";
import {
  ArrowUpRightIcon,
  PlusIcon,
  QrCodeIcon,
  UploadIcon,
} from "lucide-react";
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
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { useOrigin } from "@/components/hooks/use-hostname";
import type { EntitlementsResponse } from "@/components/pages/panel/billing/types";
import { GuestBulkImport } from "./guest-bulk-import";
import { GuestFormDialog, errorMessage } from "./guest-form-dialog";
import { GuestTable } from "./guest-table";
import { MessageComposer } from "./message-composer";
import { RsvpSummary } from "./rsvp-summary";
import { rsvpTotals, type Guest } from "./types";

/**
 * The Guests tab.
 *
 * Two plan states, and they are genuinely different products rather than one
 * product with a number turned down:
 *
 * - **`maxGuests > 0` (or unlimited)** — a saved list. Each guest gets an
 *   unguessable code, a personalised link, and their reply comes back here.
 * - **`maxGuests === 0`** — no stored guests at all, and *no cap either*. The
 *   composer becomes a quick-send: type a name, open WhatsApp, repeat. That is
 *   why the empty state is an explanation and an upgrade link rather than a
 *   disabled table — telling a free customer "0 guests allowed" would describe a
 *   feature they do have as one they have run out of.
 */
export const GuestsPanel: FC<{
  invitationId: number | string;
  teamId?: number | null;
  slug?: string | null;
  title?: string | null;
  projectData?: unknown;
  contentValues?: Record<string, unknown> | null;
  savedTemplate?: string | null;
  checkinCode?: string | null;
  onInvitationChanged?: () => void;
}> = ({
  invitationId,
  teamId,
  slug,
  title,
  projectData,
  contentValues,
  savedTemplate,
  checkinCode,
  onInvitationChanged,
}) => {
  const origin = useOrigin();

  /**
   * The id as a **number**, because a relationship write demands one.
   *
   * `useParams` hands back a string, and Payload's relationship validation
   * rejects `"2793"` for a numeric-id collection with
   * *"invalid relationships: 2793 0"* — a 400 that names the right value and
   * gives no clue that its type is the problem. Reads are unaffected (a filter is
   * a query, not a validated write), which is exactly what makes it easy to ship:
   * the list loads, and only creating fails.
   */
  const invitationRef = Number(invitationId);

  const [editing, setEditing] = useState<Guest | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const { query: guestsQuery, result } = useList<Guest>({
    resource: "guests",
    filters: [{ field: "invitation", operator: "eq", value: invitationId }],
    // The list is the working surface for the whole tab — the table, the totals
    // and the send list all read it — so it is fetched whole rather than paged.
    // The plan caps it, which is what keeps "whole" bounded.
    pagination: { pageSize: 500 },
    sorters: [{ field: "createdAt", order: "asc" }],
  });

  const { query: entitlementsQuery } = useCustom<EntitlementsResponse>({
    url: `/teams/${teamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: Boolean(teamId) },
  });

  const { mutateAsync: mintCode, mutation: minting } = useCustomMutation();

  const guests = result?.data ?? [];
  const entitlements = entitlementsQuery.data?.data?.entitlements;
  const totals = useMemo(() => rsvpTotals(guests), [guests]);

  // Fail **open** while the plan is still loading, so the tab does not flash the
  // upgrade wall at a paying customer on every page load. The API enforces the
  // real limit on write, so an optimistic UI cannot grant anything.
  const maxGuests = entitlements?.maxGuests;
  const canSaveGuests = maxGuests === undefined || maxGuests === null || maxGuests > 0;
  const canCheckin = Boolean(entitlements?.guestCheckin);
  const atCap = typeof maxGuests === "number" && maxGuests > 0 && guests.length >= maxGuests;

  const refresh = () => void guestsQuery.refetch();

  const handleMintCode = async () => {
    try {
      await mintCode({
        method: "post",
        url: `/invitations/${invitationId}/checkin-code`,
        values: {},
        successNotification: false,
      });
      toast.success(checkinCode ? "Check-in link replaced" : "Check-in link created", {
        richColors: true,
        description: checkinCode
          ? "The previous link no longer works."
          : "Share it with whoever is on the door.",
      });
      onInvitationChanged?.();
    } catch (err) {
      toast.error("Could not create a check-in link", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  if (guestsQuery.isLoading || entitlementsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {canSaveGuests ? (
        <>
          <RsvpSummary totals={totals} showCheckin={canCheckin} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
                disabled={atCap}
              >
                <PlusIcon /> Add guest
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportOpen(true)}
                disabled={atCap}
              >
                <UploadIcon /> Import list
              </Button>
            </div>

            {typeof maxGuests === "number" && (
              <p className="text-xs text-muted-foreground">
                {guests.length} of {maxGuests} guests
                {atCap && " · limit reached"}
              </p>
            )}
          </div>

          <GuestTable
            guests={guests}
            slug={slug}
            onEdit={(guest) => {
              setEditing(guest);
              setFormOpen(true);
            }}
            onChanged={refresh}
          />

          <MessageComposer
            invitationId={invitationId}
            slug={slug}
            title={title}
            projectData={projectData}
            contentValues={contentValues}
            guests={guests}
            canSaveGuests
            savedTemplate={savedTemplate}
            onGuestUpdated={refresh}
          />

          {canCheckin && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <QrCodeIcon className="size-4" /> Check-in at the door
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  Share this link with whoever is on the door. They scan guests in
                  from their own phone — no account needed, and it uses none of
                  your seats. Replacing the link revokes the old one.
                </p>
                {checkinCode && origin ? (
                  <code className="block overflow-x-auto rounded-lg bg-muted p-2 text-xs">
                    {`${origin}/checkin/${checkinCode}`}
                  </code>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleMintCode}
                    disabled={minting.isPending}
                  >
                    {checkinCode ? "Replace link" : "Create link"}
                  </Button>
                  {checkinCode && (
                    <Button asChild variant="ghost">
                      <Link href={`/checkin/${checkinCode}`} target="_blank">
                        Open scanner <ArrowUpRightIcon />
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <>
          <Empty className="rounded-lg border py-10">
            <EmptyHeader>
              <EmptyTitle>Send personally, one guest at a time</EmptyTitle>
              <EmptyDescription>
                Your {entitlements?.planName ?? "current"} plan does not include a
                saved guest list, so there is nothing to store — and no limit on
                how many people you send to. Type a name below and send.
                <br />
                <br />
                A saved list adds a private link per guest, RSVP replies you can
                see here, and QR check-in on the day.
              </EmptyDescription>
            </EmptyHeader>
            <Button asChild>
              <Link href="/billing">See plans</Link>
            </Button>
          </Empty>

          <MessageComposer
            invitationId={invitationId}
            slug={slug}
            title={title}
            projectData={projectData}
            contentValues={contentValues}
            guests={[]}
            canSaveGuests={false}
            savedTemplate={savedTemplate}
          />
        </>
      )}

      <GuestFormDialog
        invitationId={invitationRef}
        guest={editing}
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={refresh}
      />
      <GuestBulkImport
        invitationId={invitationRef}
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={refresh}
      />
    </div>
  );
};
