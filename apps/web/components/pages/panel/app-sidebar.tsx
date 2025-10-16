"use client";

import { ComponentProps, useMemo } from "react";
import {
  AudioWaveform,
  Bot,
  Command,
  Frame,
  GalleryVerticalEnd,
  Map,
  PieChart,
  Settings2,
  SquareTerminal,
  Users2Icon,
} from "lucide-react";

import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { TeamSwitcher } from "./team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  SidebarSeparator,
} from "@repo/ui/components/ui/sidebar";
import { useApiUrl, useGetIdentity } from "@refinedev/core";
import { Media, User } from "@/components/providers/payload-types";
import { useUser } from "./auth-route";
import { checkRBAC } from "@/components/providers/utils/check-rbac";

// This is sample data.
const menu = (roles: string[]) => {
  const teams = [
    {
      name: "Acme Inc",
      logo: GalleryVerticalEnd,
      plan: "Enterprise",
    },
    {
      name: "Acme Corp.",
      logo: AudioWaveform,
      plan: "Startup",
    },
    {
      name: "Evil Corp.",
      logo: Command,
      plan: "Free",
    },
  ];
  const navMain = [
    {
      title: "Invitations",
      url: "/invitations",
      icon: SquareTerminal,
    },
    {
      title: "Templates",
      url: "/templates",
      icon: Bot,
    },
    {
      title: "Users",
      url: "/users",
      icon: Users2Icon,
      can: () => checkRBAC(roles, ["user", "designer"]),
    },
    {
      title: "Settings",
      url: "/settings",
      icon: Settings2,
    },
  ];
  const projects = [
    {
      name: "Design Engineering",
      url: "#",
      icon: Frame,
    },
    {
      name: "Sales & Marketing",
      url: "#",
      icon: PieChart,
    },
    {
      name: "Travel",
      url: "#",
      icon: Map,
    },
  ];
  return {
    teams,
    navMain,
    projects,
  };
};

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const { user: userCtx } = useUser();
  const ApiUrl = useApiUrl();
  const menuItems = useMemo<any>(() => {
    if (!userCtx) return {};
    return menu(userCtx?.roles as string[]);
  }, [userCtx]);
  const user = useMemo(() => {
    if (!userCtx) return null;
    const url = new URL(ApiUrl);
    const avatarAsset = userCtx.avatarAsset as Media;
    return {
      name: userCtx.name || userCtx.username,
      email: userCtx.email,
      avatar:
        (avatarAsset && `${url.origin}${avatarAsset.url}`) ||
        "https://placehold.co/64x64",
    };
  }, [userCtx]);
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="border-b h-16 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
        <TeamSwitcher teams={menuItems.teams} />
      </SidebarHeader>

      <SidebarContent>
        <NavMain />
        {/* <NavProjects projects={data.projects} /> */}
      </SidebarContent>
      <SidebarFooter>{user && <NavUser user={user} />}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
