"use client";

import { useState } from "react";
import Link from "next/link";
import { PlusIcon, User, Users } from "lucide-react";
import { useSpace } from "@/components/providers/space-provider";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Badge } from "@repo/ui/components/ui/badge";
import { CreateTeamDialog } from "@/components/pages/panel/create-team-dialog";

export default function TeamsPage() {
  const { teams, activeTeamId, setActiveSpace, refetchTeams } = useSpace();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6 p-6 md:p-11">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Teams</h1>
          <p className="text-muted-foreground text-sm">
            Your personal space and the teams you belong to. A team runs on its
            own plan and appears here once that plan is paid for.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon />
          New team
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((team) => {
          const Icon = team.isPersonal ? User : Users;
          const memberCount = team.members?.length ?? 0;
          const isActive = team.id === activeTeamId;
          return (
            <Card key={team.id}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-md border">
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {/* The stored name, personal or not — the badge beside it
                        already says which kind of space this is. */}
                    <CardTitle className="truncate">{team.name}</CardTitle>
                    <CardDescription>
                      {memberCount} member{memberCount === 1 ? "" : "s"}
                    </CardDescription>
                  </div>
                  {team.isPersonal && <Badge variant="secondary">Personal</Badge>}
                </div>
              </CardHeader>
              <CardContent className="flex gap-2">
                <Button
                  variant={isActive ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setActiveSpace(team.id)}
                  disabled={isActive}
                >
                  {isActive ? "Active space" : "Switch to"}
                </Button>
                {!team.isPersonal && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/teams/edit/${team.id}`}>Manage</Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Ordering a team does not produce one — an operator confirming the
          transfer does. Refetch anyway, so a space provisioned while this page
          was open shows up without a reload. */}
      <CreateTeamDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) refetchTeams();
        }}
      />
    </div>
  );
}
