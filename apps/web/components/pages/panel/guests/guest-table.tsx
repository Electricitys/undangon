"use client";

import { FC, useMemo, useState } from "react";
import { useDelete } from "@refinedev/core";
import { toast } from "sonner";
import {
  CheckCircle2Icon,
  CopyIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Input } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/ui/table";
import { useOrigin } from "@/components/hooks/use-hostname";
import { errorMessage } from "./guest-form-dialog";
import {
  RSVP_FILTERS,
  RSVP_LABELS,
  rsvpStatus,
  type Guest,
  type RsvpStatus,
} from "./types";

const STATUS_VARIANT: Record<RsvpStatus, "default" | "secondary" | "outline"> = {
  attending: "default",
  maybe: "secondary",
  not_attending: "outline",
  pending: "outline",
};

export const GuestTable: FC<{
  guests: Guest[];
  slug?: string | null;
  onEdit: (guest: Guest) => void;
  onChanged?: () => void;
}> = ({ guests, slug, onEdit, onChanged }) => {
  const origin = useOrigin();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<RsvpStatus | "all">("all");
  const [group, setGroup] = useState<string>("all");
  const { mutateAsync: remove } = useDelete();

  const groups = useMemo(
    () =>
      [...new Set(guests.map((g) => g.group).filter(Boolean))].sort() as string[],
    [guests],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return guests.filter((guest) => {
      if (status !== "all" && rsvpStatus(guest) !== status) return false;
      if (group !== "all" && guest.group !== group) return false;
      if (!needle) return true;
      return [guest.name, guest.phone, guest.email, guest.group]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle));
    });
  }, [guests, search, status, group]);

  const copyLink = async (guest: Guest) => {
    if (!origin || !slug) return;
    const url = `${origin}/i/${slug}?to=${encodeURIComponent(guest.code ?? "")}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied", {
        richColors: true,
        description: `Personal link for ${guest.name}.`,
      });
    } catch {
      toast.error("Could not copy the link", { richColors: true });
    }
  };

  const handleDelete = async (guest: Guest) => {
    try {
      await remove({ resource: "guests", id: guest.id, successNotification: false });
      toast.success("Guest removed", { richColors: true });
      onChanged?.();
    } catch (err) {
      toast.error("Could not remove this guest", {
        richColors: true,
        description: errorMessage(err),
      });
    }
  };

  if (guests.length === 0) {
    return (
      <Empty className="py-12">
        <EmptyHeader>
          <EmptyTitle>No guests yet</EmptyTitle>
          <EmptyDescription>
            Add guests one at a time, or paste a list. Each one gets their own
            link, so you can see who replied.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <SearchIcon className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search name, phone or group"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Select value={status} onValueChange={(v) => setStatus(v as RsvpStatus | "all")}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RSVP_FILTERS.map((filter) => (
              <SelectItem key={filter.value} value={filter.value}>
                {filter.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {groups.length > 0 && (
          <Select value={group} onValueChange={setGroup}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All groups</SelectItem>
              {groups.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Guest</TableHead>
              <TableHead>Group</TableHead>
              <TableHead>RSVP</TableHead>
              <TableHead className="text-right">Seats</TableHead>
              <TableHead className="w-px" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((guest) => {
              const state = rsvpStatus(guest);
              return (
                <TableRow key={guest.id} data-testid="guest-row">
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">
                        {[guest.salutation, guest.name].filter(Boolean).join(" ")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {guest.phone || guest.email || "No contact"}
                        {guest.checkin?.checkedInAt && (
                          <span className="ml-2 inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2Icon className="size-3" /> arrived
                          </span>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {guest.group || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[state]}>
                      {RSVP_LABELS[state]}
                    </Badge>
                    {state === "attending" && guest.rsvp?.partySize != null && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {guest.rsvp.partySize} coming
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {guest.seats ?? 1}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Copy personal link"
                        onClick={() => copyLink(guest)}
                      >
                        <CopyIcon />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Edit"
                        onClick={() => onEdit(guest)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Remove"
                        onClick={() => handleDelete(guest)}
                      >
                        <TrashIcon />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {visible.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No guests match those filters.
        </p>
      )}
    </div>
  );
};
