"use client";

import { FC, useMemo, useState } from "react";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { errorMessage } from "./guest-form-dialog";
import { parseGuestLines } from "./types";

const PLACEHOLDER = `Budi Santoso, 0812 3456 7890, Kantor
Ayu Lestari, 0813 1111 2222, Keluarga
Pak Hasan`;

/**
 * Paste-a-list import.
 *
 * Goes through `POST /invitations/guests/bulk` rather than looping `useCreate`,
 * and that is the whole reason it exists: the endpoint measures the batch against
 * the plan's remaining allowance **once**, so the result is "all of them" or
 * "none of them, and here is why". A client-side loop would stop halfway on a
 * cap and leave the host guessing which names made it.
 */
export const GuestBulkImport: FC<{
  invitationId: number | string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported?: () => void;
}> = ({ invitationId, open, onOpenChange, onImported }) => {
  const [text, setText] = useState("");
  const { mutateAsync, mutation } = useCustomMutation();

  const parsed = useMemo(() => parseGuestLines(text), [text]);

  const handleImport = async () => {
    if (!parsed.guests.length) return;

    try {
      const res = await mutateAsync({
        method: "post",
        url: "/invitations/guests/bulk",
        values: { invitationId, guests: parsed.guests },
        successNotification: false,
      });

      const created =
        (res?.data as { created?: number } | undefined)?.created ??
        parsed.guests.length;

      toast.success(`${created} guest${created === 1 ? "" : "s"} added`, {
        richColors: true,
      });
      setText("");
      onOpenChange(false);
      onImported?.();
    } catch (err) {
      toast.error("Nothing was imported", {
        richColors: true,
        // The endpoint's message names the cap and how much room is left, which
        // is the only thing that tells the host what to do next.
        description: errorMessage(err),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import guests</DialogTitle>
          <DialogDescription>
            One guest per line: <code>Name, phone, group</code>. Phone and group
            are optional, and you can paste straight from a spreadsheet.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="guest-import">Guest list</Label>
          <Textarea
            id="guest-import"
            rows={10}
            value={text}
            placeholder={PLACEHOLDER}
            onChange={(e) => setText(e.target.value)}
            className="font-mono text-sm"
          />
          <p className="text-xs text-muted-foreground">
            {parsed.guests.length} guest
            {parsed.guests.length === 1 ? "" : "s"} ready
            {parsed.skipped > 0 &&
              ` · ${parsed.skipped} line${parsed.skipped === 1 ? "" : "s"} skipped (no name)`}
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleImport}
            disabled={!parsed.guests.length || mutation.isPending}
          >
            Import {parsed.guests.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
