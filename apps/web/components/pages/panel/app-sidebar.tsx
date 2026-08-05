"use client";

import { ComponentProps, useMemo } from "react";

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
import { useApiUrl } from "@refinedev/core";
import { Media } from "@/components/providers/payload-types";
import { useUser } from "./auth-route";

type User = {
  name: string;
  email: string;
  avatar: string;
  roles: string[];
};

export function AppSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const { user: userCtx } = useUser();
  const ApiUrl = useApiUrl();
  const user: User | null = useMemo(() => {
    if (!userCtx) return null;
    const url = new URL(ApiUrl);
    const avatarAsset = userCtx.avatarAsset as Media;
    return {
      name: userCtx.name || userCtx.username,
      email: userCtx.email as string,
      roles: userCtx.roles as string[],
      avatar:
        (avatarAsset && `${url.origin}${avatarAsset.thumbnailURL}`) ||
        "https://placehold.co/64x64",
    };
  }, [userCtx, ApiUrl]);
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="border-b h-16 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
        <TeamSwitcher />
      </SidebarHeader>

      <SidebarContent>
        <NavMain />
      </SidebarContent>
      <SidebarFooter>{user && <NavUser user={user} />}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
