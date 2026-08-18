"use client";

import {
  BadgeCheckIcon,
  CoinsIcon,
  CreditCardIcon,
  HomeIcon,
  ReceiptTextIcon,
  StoreIcon,
  ImageIcon,
  PackageIcon,
  ShapesIcon,
  LayoutTemplateIcon,
  PaletteIcon,
  Settings2Icon,
  SquareTerminalIcon,
  Users2Icon,
  UsersRoundIcon,
  type LucideIcon,
} from "lucide-react";

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarSeparator,
} from "@repo/ui/components/ui/sidebar";
import { FC } from "react";
import Link from "next/link";
import { checkRBAC } from "@/components/providers/utils/check-rbac";
import { ADMIN_ROLES, DESIGNER_ROLES } from "@/components/constants";
import { useUser } from "./auth-route";

type Item = {
  title: string;
  url: string;
  icon?: LucideIcon;
  isActive?: boolean;
  can: (roles: string[]) => boolean;
};

type Group = {
  /** Omit for the leading, unlabelled group. */
  label?: string;
  items: Item[];
};

const isDesigner = (roles: string[]) => checkRBAC(roles, DESIGNER_ROLES);

/**
 * Role-aware navigation. Each item's `can` predicate MUST agree with the
 * server-side guard on its route (`requireRole` in `server-auth.ts`) — a visible
 * item the route rejects is a dead link, and a hidden item with no guard is
 * security theatre.
 *
 * The customer/designer split shows up as two things: customers get a read-only
 * `/catalog` instead of template authoring, and designers get their own
 * "Designer Studio" group. Designers are also customers, so they keep
 * Invitations.
 *
 * `Teams` is the one deliberate exception to the rule above, and it is not
 * security theatre: `/teams` renders only the caller's own spaces (it reads
 * `useSpace()` → `/teams/mine`), so there is nothing there to gate. It sits under
 * Administration because the switcher and the user menu now cover the same ground
 * for everyone else — hiding it is decluttering, not a privilege boundary, so the
 * route keeps no `requireRole`. A guard on the segment would also lock team owners
 * out of `/teams/edit/[id]`, which is nested under it and is where the user menu's
 * "Team settings" goes.
 */
const navGroups: Group[] = [
  {
    items: [
      { title: "Dashboard", url: "/dashboard", icon: HomeIcon, can: () => true },
      {
        title: "My Invitations",
        url: "/invitations",
        icon: SquareTerminalIcon,
        can: (roles) => !checkRBAC(roles, ["system-admin"]),
      },
      {
        title: "Browse Templates",
        url: "/catalog",
        icon: LayoutTemplateIcon,
        can: (roles) => !checkRBAC(roles, ["system-admin"]),
      },
      {
        // User content, not platform administration: the library shows the
        // signed-in user's own uploads and their team's shared files.
        title: "Assets",
        url: "/media",
        icon: ImageIcon,
        can: () => true,
      },
    ],
  },
  {
    label: "Designer Studio",
    items: [
      {
        title: "My Templates",
        url: "/templates",
        icon: PaletteIcon,
        can: isDesigner,
      },
      {
        title: "Block Packs",
        url: "/blocks/packs",
        icon: PackageIcon,
        can: isDesigner,
      },
      {
        title: "Earnings",
        url: "/studio/earnings",
        icon: CoinsIcon,
        can: isDesigner,
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        // The team's own plan and usage, not the public price list — a
        // signed-in user asking "what am I on?" should not be sent to marketing.
        title: "Billing",
        url: "/billing",
        icon: CreditCardIcon,
        can: () => true,
      },
      {
        title: "Settings",
        url: "/settings",
        icon: Settings2Icon,
        can: () => true,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        title: "Teams",
        url: "/teams",
        icon: UsersRoundIcon,
        can: (roles) => checkRBAC(roles, ADMIN_ROLES),
      },
      {
        title: "Users",
        url: "/users",
        icon: Users2Icon,
        can: (roles) => checkRBAC(roles, ADMIN_ROLES),
      },
      {
        title: "Orders",
        url: "/admin/orders",
        icon: ReceiptTextIcon,
        can: (roles) => checkRBAC(roles, ADMIN_ROLES),
      },
      {
        title: "Subscriptions",
        url: "/admin/subscriptions",
        icon: BadgeCheckIcon,
        can: (roles) => checkRBAC(roles, ADMIN_ROLES),
      },
      {
        title: "Marketplace",
        url: "/admin/marketplace",
        icon: StoreIcon,
        can: (roles) => checkRBAC(roles, ADMIN_ROLES),
      },
    ],
  },
];

export function NavMain() {
  const { user } = useUser();
  const roles = (user?.roles ?? []) as string[];

  // A group whose every item is gated away must not render its label — an empty
  // "Designer Studio" heading is what a customer would otherwise see.
  const visible = navGroups
    .map((group) => ({ ...group, items: group.items.filter((i) => i.can(roles)) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {visible.map((group, index) => (
        <div key={group.label ?? "main"}>
          {index > 0 && <SidebarSeparator className="mx-0" />}
          <SidebarGroup>
            {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
            <SidebarMenu>
              {group.items.map((item) => (
                <MenuButton key={item.title} item={item} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </div>
      ))}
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
