"use client";

import {
  BadgeCheck,
  Bell,
  CreditCard,
  EllipsisVerticalIcon,
  LogOut,
  Sparkles,
  User,
  UsersRound,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/ui/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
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
import { useLogout } from "@refinedev/core";
import Link from "next/link";
import { useSpace } from "@/components/providers/space-provider";
import { useEntitlements } from "@/components/pages/panel/billing/use-entitlements";
import { isFreeTier } from "@/components/pages/panel/billing/types";

export function NavUser({
  user,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
  };
}) {
  const { mutate: handleLogout } = useLogout();
  const { isMobile } = useSidebar();
  // The settings entry below is per-space, so it needs the active one. This menu
  // is the only door to it now that the sidebar no longer lists Teams.
  const { activeTeam, activeTeamId } = useSpace();
  // Shares its request with the switcher directly above, which reads the plan
  // name from the same response.
  const { entitlements } = useEntitlements(activeTeamId);
  const showUpgrade = isFreeTier(entitlements);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarImage
                  src={user.avatar}
                  alt={user.name}
                  className="object-cover"
                />
                <AvatarFallback className="rounded-lg">UN</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs">{user.email}</span>
              </div>
              <EllipsisVerticalIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage
                    src={user.avatar}
                    alt={user.name}
                    className="object-cover"
                  />
                  <AvatarFallback className="rounded-lg">CN</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {/*
             * "Upgrade to Pro" used to sit in this slot with no handler and no
             * href — leftover shadcn boilerplate that promised a plan change this
             * menu could not make. It was deleted rather than pointed at
             * `/billing`, because "Billing" below already goes there.
             *
             * An upgrade entry is back, and the objection no longer holds: it goes
             * to `/billing/upgrade`, a different route with a different job (the
             * full-screen purchase flow, `(focus)` group), and it only renders for
             * a space that is actually on the free tier — so it is never a second
             * door to the page below, and never a suggestion to buy something the
             * space already has.
             *
             * The other two were dead the same way. They now have destinations:
             * the routes existed all along.
             *
             * The space settings entry is the same story once more: it shipped
             * pointing at `/team/edit/5` — singular segment, hardcoded id — a
             * route that has never existed. It is built from the active space now.
             */}
            {showUpgrade && (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link href={"/billing/upgrade"}>
                      <Sparkles />
                      Upgrade plan
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href={"/account"}>
                  <BadgeCheck />
                  Account
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={"/billing"}>
                  <CreditCard />
                  Billing
                </Link>
              </DropdownMenuItem>
              {activeTeam && (
                <DropdownMenuItem asChild>
                  <Link href={`/teams/edit/${activeTeam.id}`}>
                    {activeTeam.isPersonal ? <User /> : <UsersRound />}
                    {activeTeam.isPersonal ? "Space settings" : "Team settings"}
                  </Link>
                </DropdownMenuItem>
              )}
              {/*
               * A second door to the same page. The bell in `PanelHeader` is the
               * primary one, because that is where the unread count can actually
               * be seen without opening a menu.
               */}
              <DropdownMenuItem asChild>
                <Link href={"/notifications"}>
                  <Bell />
                  Notifications
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handleLogout({ redirectPath: "/login" })}
            >
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
