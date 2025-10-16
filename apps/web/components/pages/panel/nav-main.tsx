"use client";

import {
  BotIcon,
  ChevronRight,
  CreditCardIcon,
  HomeIcon,
  LayoutDashboard,
  Settings2Icon,
  SquareTerminalIcon,
  Users2Icon,
  type LucideIcon,
} from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
} from "@repo/ui/components/ui/sidebar";
import { FC } from "react";
import Link from "next/link";
import { checkRBAC } from "@/components/providers/utils/check-rbac";
import { useUser } from "./auth-route";

type Item = {
  title: string;
  url: string;
  icon?: LucideIcon;
  isActive?: boolean;
  can: (roles: string[]) => boolean;
};

const navMain: Item[] = [
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: HomeIcon,
    can: () => true,
  },
  {
    title: "Invitations",
    url: "/invitations",
    icon: SquareTerminalIcon,
    can: () => true,
  },
  {
    title: "Templates",
    url: "/templates",
    icon: BotIcon,
    can: () => true,
  },
];

const navPlatform: Item[] = [
  {
    title: "Media",
    url: "/media",
    icon: SquareTerminalIcon,
    can: () => true,
  },
  {
    title: "Billing",
    url: "/billing",
    icon: CreditCardIcon,
    can: () => true,
  },
  {
    title: "Users",
    url: "/users",
    icon: Users2Icon,
    can: (roles: string[]) => !checkRBAC(roles, ["user", "designer"]),
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings2Icon,
    can: () => true,
  },
];

export function NavMain() {
  const { user } = useUser();
  return (
    <>
      <SidebarGroup>
        <SidebarMenu>
          {navMain.map((item) => {
            const allowed = item.can(user?.roles as string[]);
            if (!allowed) return null;
            return <MenuButton key={item.title} item={item} />;
          })}
        </SidebarMenu>
      </SidebarGroup>
      <SidebarSeparator className="mx-0" />
      <SidebarGroup>
        <SidebarGroupLabel>Platform</SidebarGroupLabel>
        <SidebarMenu>
          {navPlatform.map((item) => {
            const allowed = item.can(user?.roles as string[]);
            if (!allowed) return null;
            return <MenuButton key={item.title} item={item} />;
          })}
        </SidebarMenu>
      </SidebarGroup>
    </>
  );
}

const MenuButton: FC<{
  item: Item;
}> = ({ item, ...props }) => {
  return (
    <SidebarMenuButton asChild {...props} tooltip={item.title}>
      <Link href={item.url}>
        {item.icon && <item.icon />}
        <span>{item.title}</span>
      </Link>
    </SidebarMenuButton>
  );
};
