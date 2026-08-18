"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Plus, User, Users } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@repo/ui/components/ui/sidebar";
import { Team } from "@/components/providers/payload-types";
import { useSpace } from "@/components/providers/space-provider";
import { CreateTeamDialog } from "@/components/pages/panel/create-team-dialog";

/**
 * The stored name, for every kind of space.
 *
 * This used to substitute the literal "Personal" for a personal team, which made
 * the name column useless — and meant naming personal spaces after their owner
 * (`ensurePersonalTeam`) would not have shown up anywhere. The category still
 * reads clearly from the subtitle and the icon.
 */
const teamLabel = (team: Team) => team.name;
const teamSubtitle = (team: Team) => {
  return team.isPersonal ? "Personal space" : "Team";
};

export function TeamSwitcher() {
  const { isMobile } = useSidebar();
  const { teams, activeTeam, activeTeamId, setActiveSpace, refetchTeams } =
    useSpace();
  const [createOpen, setCreateOpen] = React.useState(false);

  if (!activeTeam) {
    return null;
  }

  const ActiveIcon = activeTeam.isPersonal ? User : Users;

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                  <ActiveIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {teamLabel(activeTeam)}
                  </span>
                  <span className="truncate text-xs">
                    {teamSubtitle(activeTeam)}
                  </span>
                </div>
                <ChevronsUpDown className="ml-auto" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
              align="start"
              side={isMobile ? "bottom" : "right"}
              sideOffset={4}
            >
              <DropdownMenuLabel className="text-muted-foreground text-xs">
                Spaces
              </DropdownMenuLabel>
              {teams.map((team) => {
                const Icon = team.isPersonal ? User : Users;
                return (
                  <DropdownMenuItem
                    key={team.id}
                    onClick={() => setActiveSpace(team.id)}
                    className="gap-2 p-2"
                  >
                    <div className="flex size-6 items-center justify-center rounded-md border">
                      <Icon className="size-4 shrink-0" />
                    </div>
                    <span className="truncate">{teamLabel(team)}</span>
                    {team.id === activeTeamId && (
                      <Check className="ml-auto size-4" />
                    )}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="gap-2 p-2"
                onSelect={(e) => {
                  e.preventDefault();
                  setCreateOpen(true);
                }}
              >
                <div className="flex size-6 items-center justify-center rounded-md border bg-transparent">
                  <Plus className="size-4" />
                </div>
                <div className="text-muted-foreground font-medium">
                  Create team
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      {/* Buying a team records an order; the space itself appears once an
          operator confirms the transfer, so there is nothing to switch to yet. */}
      <CreateTeamDialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) refetchTeams();
        }}
      />
    </>
  );
}
