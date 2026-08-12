"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useDelete, useList, useUpdate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import {
  CheckIcon,
  EllipsisVerticalIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  Trash2Icon,
} from "lucide-react";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Input } from "@repo/ui/components/ui/input";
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import type { User } from "@/components/providers/payload-types";
import {
  ROLE_OPTIONS,
  roleBadgeVariant,
  roleLabel,
} from "@/components/constants";
import { useUser } from "@/components/pages/panel/auth-route";
import { UserAvatar } from "@/components/pages/panel/user-avatar";

dayjs.extend(relativeTime);

const TABS = [
  { label: "Everyone", value: "all" },
  { label: "Operators", value: "operators" },
  { label: "Designers", value: "designer" },
  { label: "Customers", value: "user" },
];

/**
 * User administration.
 *
 * Mirrors the API's rule about who may act on whom rather than restating it:
 * `system-admin` reaches everyone, `admin` reaches customers and designers but
 * never another operator. Rows they cannot touch are still *listed* — hiding them
 * would make the list quietly disagree with the count, and an admin seeing that a
 * platform operator exists is not a leak — but their actions are disabled and say
 * why.
 *
 * That mirroring is presentation, never enforcement: `canUpdateUser`,
 * `canDeleteUser` and the field-level lock on `roles` are what actually hold, and
 * they hold against a request that never loads this page.
 */
export default function UserList() {
  useDocumentTitle("Users");

  const { user: currentUser } = useUser();
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<User | null>(null);

  const isSysAdmin = (currentUser?.roles ?? []).includes("system-admin");

  const filters = useMemo(() => {
    const list: Record<string, unknown>[] = [];
    if (tab === "operators") {
      list.push({
        field: "roles",
        operator: "in",
        value: ["admin", "system-admin"],
      });
    } else if (tab !== "all") {
      list.push({ field: "roles", operator: "in", value: [tab] });
    }
    const term = search.trim();
    if (term) {
      // One box, three columns. An operator looking someone up has whichever
      // identifier they were given — a support email, a username from a URL, or
      // the name on the account — and being asked which kind it is is friction
      // for no gain.
      list.push({
        operator: "or",
        value: [
          { field: "email", operator: "contains", value: term },
          { field: "username", operator: "contains", value: term },
          { field: "name", operator: "contains", value: term },
        ],
      });
    }
    return list;
  }, [tab, search]);

  const {
    result,
    query: { isFetching, isFetched, refetch },
  } = useList<User>({
    resource: "users",
    pagination: { pageSize: 50 },
    sorters: [{ field: "createdAt", order: "desc" }],
    filters: filters as never,
    meta: { depth: 1 },
  });

  const { mutateAsync: update } = useUpdate<User>();
  const { mutateAsync: remove } = useDelete<User>();

  const users = useMemo(() => result?.data ?? [], [result]);

  /** The API's rule, restated for the UI only. See the note above. */
  const manageable = (target: User): boolean => {
    if (currentUser?.id === target.id) return true;
    if (isSysAdmin) return true;
    const roles = (target.roles ?? []) as string[];
    return !roles.includes("admin") && !roles.includes("system-admin");
  };

  const setRoles = async (target: User, roles: string[]) => {
    try {
      await update({
        resource: "users",
        id: target.id,
        values: { roles },
        successNotification: false,
        errorNotification: false,
      });
      toast.success(
        `${target.name || target.username} is now ${roles.map(roleLabel).join(" + ")}.`,
      );
      await refetch();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not change that role.",
      );
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove({
        resource: "users",
        id: deleting.id,
        successNotification: false,
        errorNotification: false,
      });
      toast.success(`${deleting.name || deleting.username} was deleted.`);
      setDeleting(null);
      await refetch();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete that account.",
      );
    }
  };

  return (
    <ListView>
      <ListViewHeader title="Users" />

      <div className="flex flex-wrap items-center gap-2 px-11 pb-4">
        {TABS.map((entry) => (
          <Button
            key={entry.value}
            size="sm"
            variant={tab === entry.value ? "default" : "outline"}
            onClick={() => setTab(entry.value)}
          >
            {entry.label}
          </Button>
        ))}
        <div className="relative ml-auto w-full max-w-xs">
          <SearchIcon className="text-muted-foreground absolute left-2.5 top-1/2 size-4 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, username or email"
            className="pl-8"
          />
        </div>
        <Button size="sm" asChild>
          <Link href="/users/create">
            <PlusIcon className="size-4" /> New user
          </Link>
        </Button>
      </div>

      <div className="px-11 pb-10">
        {!isFetched ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>
                {search || tab !== "all"
                  ? "Nobody matches that"
                  : "No users yet"}
              </EmptyTitle>
              <EmptyDescription>
                {search || tab !== "all"
                  ? "Try a different search, or switch back to Everyone."
                  : "Accounts appear here as people register."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div
            className={isFetching ? "opacity-60 transition-opacity" : undefined}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const roles = (user.roles ?? []) as string[];
                  const canManage = manageable(user);
                  const isSelf = currentUser?.id === user.id;

                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <UserAvatar user={user} className="size-9" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/users/edit/${user.id}`}
                                className="font-medium hover:underline"
                              >
                                {user.name || user.username}
                              </Link>
                              {isSelf && (
                                <Badge variant="outline" className="text-xs">
                                  You
                                </Badge>
                              )}
                            </div>
                            <div className="text-muted-foreground truncate text-xs">
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {roles.length === 0 ? (
                            <span className="text-muted-foreground text-xs">
                              —
                            </span>
                          ) : (
                            roles.map((role) => (
                              <Badge
                                key={role}
                                variant={roleBadgeVariant(role)}
                              >
                                {roleLabel(role)}
                              </Badge>
                            ))
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-muted-foreground text-sm">
                        {user.createdAt ? dayjs(user.createdAt).fromNow() : "—"}
                      </TableCell>

                      <TableCell>
                        {canManage ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm">
                                <EllipsisVerticalIcon />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/users/edit/${user.id}`}>
                                  Edit profile
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuLabel className="text-muted-foreground text-xs">
                                Roles
                              </DropdownMenuLabel>
                              {ROLE_OPTIONS.filter(
                                // Only a platform operator may hand out
                                // operator roles, matching `canWriteRoles`.
                                (role) =>
                                  isSysAdmin ||
                                  !["admin", "system-admin"].includes(
                                    role.value,
                                  ),
                              ).map((role) => {
                                const held = roles.includes(role.value);
                                return (
                                  <DropdownMenuItem
                                    key={role.value}
                                    onClick={() =>
                                      setRoles(
                                        user,
                                        held
                                          ? roles.filter(
                                              (r) => r !== role.value,
                                            )
                                          : [...roles, role.value],
                                      )
                                    }
                                    // Removing your own last operator role would
                                    // lock you out of this very page, and the
                                    // recovery is a database edit.
                                    disabled={
                                      isSelf &&
                                      held &&
                                      ["admin", "system-admin"].includes(
                                        role.value,
                                      )
                                    }
                                  >
                                    <span className="flex-1">{role.label}</span>
                                    {held && <CheckIcon className="size-4" />}
                                  </DropdownMenuItem>
                                );
                              })}
                              {!isSelf && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onClick={() => setDeleting(user)}
                                  >
                                    <Trash2Icon className="size-4" /> Delete
                                    account
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="text-muted-foreground inline-flex p-2">
                                <ShieldIcon className="size-4" />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              Only a platform operator can manage another
                              operator.
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {deleting?.name || deleting?.username}?
            </DialogTitle>
            <DialogDescription asChild>
              {/*
                Says what actually happens, which is less than an operator
                assumes. Every content foreign key is `ON DELETE SET NULL`, so
                the rows survive the account: `Users.afterDelete` removes the
                personal team, and the invitations, templates and uploads in it
                are left with no owner and no team rather than removed. A
                published invitation is looked up by slug alone, so it also stays
                reachable. Promising erasure here would be the un-backed claim
                that matters most, because an operator would stop looking.
              */}
              <div className="space-y-2">
                <p>
                  The account and its personal space are removed, and they can
                  no longer sign in. This cannot be undone.
                </p>
                <p>
                  Their invitations, templates and uploads are <b>not</b>{" "}
                  deleted — they are left without an owner, and anything already
                  published stays reachable at its link. Unpublish those first
                  if this is a data-erasure request.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListView>
  );
}
