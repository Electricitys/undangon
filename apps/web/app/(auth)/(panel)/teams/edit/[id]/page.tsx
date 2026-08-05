"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useShow, useUpdate, useDelete } from "@refinedev/core";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";

import { Team, User } from "@/components/providers/payload-types";
import { clientSDK } from "@/components/providers/client-sdk";
import { useSpace } from "@/components/providers/space-provider";
import { useUser } from "@/components/pages/panel/auth-route";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Field, FieldLabel } from "@repo/ui/components/ui/field";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { Badge } from "@repo/ui/components/ui/badge";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";

type MemberRow = NonNullable<Team["members"]>[number];
type Role = "owner" | "member";

const relId = (value: unknown): number | undefined => {
  if (value == null) return undefined;
  if (typeof value === "object") return (value as { id?: number }).id;
  return value as number;
};

const memberUser = (m: MemberRow): User | null =>
  typeof m.member === "object" && m.member ? (m.member as User) : null;

/** Members shaped for a Payload array-field write (relationship as id). */
const serializeMembers = (members: MemberRow[] = []) =>
  members.map((m) => ({
    member: relId(m.member),
    role: (m.role ?? ["member"]) as Role[],
  }));

export default function TeamManagePage() {
  const router = useRouter();
  const { id } = useParams();
  const teamId = id as string;
  const { user } = useUser();
  const { refetchTeams } = useSpace();

  const {
    result: team,
    query: { isLoading, refetch },
  } = useShow<Team>({ resource: "teams", id: teamId, meta: { depth: 2 } });

  const { mutate: update, mutation: { isPending: isUpdating } } = useUpdate();
  const { mutate: remove } = useDelete();

  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [adding, setAdding] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    if (team?.name) setName(team.name);
  }, [team?.name]);

  if (isLoading || !team) {
    return (
      <div className="flex items-center justify-center p-16">
        <Spinner />
      </div>
    );
  }

  const members = team.members ?? [];
  const isOwner = relId(team.owner) === user?.id;
  const canManage = isOwner; // access control also enforces this server-side

  const saveMembers = (next: MemberRow[], successMsg: string) => {
    update(
      { resource: "teams", id: teamId, values: { members: serializeMembers(next) } },
      {
        onSuccess: () => {
          toast.success(successMsg, { richColors: true });
          refetch();
          refetchTeams();
        },
      },
    );
  };

  const handleRename = () => {
    if (!name.trim()) return;
    update(
      { resource: "teams", id: teamId, values: { name: name.trim() } },
      {
        onSuccess: () => {
          toast.success("Team renamed", { richColors: true });
          refetch();
          refetchTeams();
        },
      },
    );
  };

  const handleAddMember = async () => {
    const value = identifier.trim();
    if (!value) return;
    setAdding(true);
    try {
      const res = await clientSDK().find(
        {
          collection: "users",
          where: {
            or: [{ email: { equals: value } }, { username: { equals: value } }],
          },
          limit: 1,
        },
        { credentials: "include" },
      );
      const found = res.docs?.[0] as User | undefined;
      if (!found) {
        toast.error("No user found with that email or username.", {
          richColors: true,
        });
        return;
      }
      if (members.some((m) => relId(m.member) === found.id)) {
        toast.info("That user is already a member.", { richColors: true });
        return;
      }
      saveMembers(
        [...members, { member: found.id, role: ["member"] } as MemberRow],
        `Added ${found.name || found.username || found.email}`,
      );
      setIdentifier("");
    } catch {
      toast.error("Could not look up that user.", { richColors: true });
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveMember = (target: MemberRow) => {
    saveMembers(
      members.filter((m) => relId(m.member) !== relId(target.member)),
      "Member removed",
    );
  };

  const handleRoleChange = (target: MemberRow, role: Role) => {
    saveMembers(
      members.map((m) =>
        relId(m.member) === relId(target.member) ? { ...m, role: [role] } : m,
      ),
      "Role updated",
    );
  };

  const handleDelete = () => {
    remove(
      { resource: "teams", id: teamId },
      {
        onSuccess: () => {
          toast.success("Team deleted", { richColors: true });
          refetchTeams();
          router.push("/teams");
        },
        onError: (err) => {
          toast.error(err?.message || "Could not delete team.", {
            richColors: true,
          });
        },
      },
    );
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6 p-6 md:p-11">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-2 -ml-2"
          onClick={() => router.push("/teams")}
        >
          ← Teams
        </Button>
        <h1 className="text-2xl font-semibold">{team.name}</h1>
        <p className="text-muted-foreground text-sm">Manage this team&apos;s name and members.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Name</CardTitle>
        </CardHeader>
        <CardContent className="flex items-end gap-3">
          <Field className="flex-1">
            <FieldLabel htmlFor="team-name">Team name</FieldLabel>
            <Input
              id="team-name"
              value={name}
              disabled={!canManage}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Button
            onClick={handleRename}
            disabled={!canManage || isUpdating || name.trim() === team.name}
          >
            Save
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {members.length} member{members.length === 1 ? "" : "s"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {canManage && (
            <div className="flex items-end gap-2">
              <Field className="flex-1">
                <FieldLabel htmlFor="add-member">Add by email or username</FieldLabel>
                <Input
                  id="add-member"
                  placeholder="teammate@example.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddMember();
                    }
                  }}
                />
              </Field>
              <Button onClick={handleAddMember} disabled={adding || !identifier.trim()}>
                {adding ? <Spinner /> : <UserPlus className="size-4" />}
                Add
              </Button>
            </div>
          )}

          <Separator />

          <ul className="flex flex-col divide-y">
            {members.map((m) => {
              const u = memberUser(m);
              const mid = relId(m.member);
              const role: Role = m.role?.includes("owner") ? "owner" : "member";
              const isTeamOwner = mid === relId(team.owner);
              return (
                <li
                  key={mid ?? Math.random()}
                  className="flex items-center gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {u?.name || u?.username || u?.email || `User #${mid}`}
                      {mid === user?.id && (
                        <span className="text-muted-foreground"> (you)</span>
                      )}
                    </p>
                    {u?.email && (
                      <p className="text-muted-foreground truncate text-xs">
                        {u.email}
                      </p>
                    )}
                  </div>

                  {isTeamOwner ? (
                    <Badge variant="secondary">Owner</Badge>
                  ) : canManage ? (
                    <>
                      <Select
                        value={role}
                        onValueChange={(v) => handleRoleChange(m, v as Role)}
                      >
                        <SelectTrigger size="sm" className="w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="member">Member</SelectItem>
                          <SelectItem value="owner">Owner</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveMember(m)}
                        aria-label="Remove member"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="outline">{role}</Badge>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {canManage && !team.isPersonal && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>
              Deleting a team removes it for all members. Content stays owned by
              its creators but leaves this space.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="size-4" />
              Delete team
            </Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{team.name}”?</DialogTitle>
            <DialogDescription>
              This can&apos;t be undone. All members lose access to this space.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete team
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
