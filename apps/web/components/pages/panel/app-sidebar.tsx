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
} from "@repo/ui/components/ui/sidebar";
import { useGetIdentity } from "@refinedev/core";
import { Media, User } from "@/components/providers/payload-types";

// This is sample data.
const menu = {
  teams: [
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
  ],
  navMain: [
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
    },
    {
      title: "Settings",
      url: "/settings",
      icon: Settings2,
    },
  ],
  projects: [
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
  ],
};

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const { data, isLoading } = useGetIdentity<User>();
  const user = useMemo(() => {
    if (!data) return null;
    const avatarAsset = data.avatarAsset as Media;
    return {
      name: data.name || data.username,
      email: data.email,
      avatar: (avatarAsset && avatarAsset.url) || "https://placehold.co/64x64",
    };
  }, [data]);
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher teams={menu.teams} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={menu.navMain} />
        {/* <NavProjects projects={data.projects} /> */}
      </SidebarContent>
      <SidebarFooter>
        {user && <NavUser user={user} loading={isLoading} />}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
