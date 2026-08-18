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
import type { EntitlementsResponse } from "@/components/pages/panel/billing/types";
import { useCustom } from "@refinedev/core";

/**
 * The stored name, for every kind of space.
 *
 * This used to substitute the literal "Personal" for a personal team, which made
 * the name column useless — and meant naming personal spaces after their owner
 * (`ensurePersonalTeam`) would not have shown up anywhere. The category now reads
 * from the icon alone (`User` vs `Users`), because the subtitle carries the plan.
 */
const teamLabel = (team: Team) => team.name;

/**
 * The kind of space — shown only until the plan lands. The plan is the more
 * useful answer ("what am I allowed?"), but it takes a request, and showing
 * nothing until it arrives makes the header jump. Guessing "Free" instead would
 * state a plan we have not confirmed.
 */
const teamSubtitle = (team: Team) => {
  return team.isPersonal ? "Personal space" : "Team";
};

export function TeamSwitcher() {
  const { isMobile } = useSidebar();
  const { teams, activeTeam, activeTeamId, setActiveSpace, refetchTeams } =
    useSpace();
  const [createOpen, setCreateOpen] = React.useState(false);

  // The plan lives on `subscriptions`, not on the team, so `/teams/mine` cannot
  // carry it — this is the same endpoint the billing page reads, and Refine keys
  // `useCustom` by url, so the two share one cache entry and one refetch.
  //
  // Called above the early return below to keep hook order stable; `enabled`
  // covers the pre-load window where there is no active space yet.
  const { result: entitlementsResult } = useCustom<EntitlementsResponse>({
    url: `/teams/${activeTeamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: Boolean(activeTeamId) },
  });
  const planName = entitlementsResult?.data?.entitlements?.planName;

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
                    {planName ? `${planName} plan` : teamSubtitle(activeTeam)}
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
