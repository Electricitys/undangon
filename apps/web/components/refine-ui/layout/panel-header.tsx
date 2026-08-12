"use client";

import type { PropsWithChildren, ReactNode } from "react";
import { Separator } from "@repo/ui/components/ui/separator";
import { SidebarTrigger } from "@repo/ui/components/ui/sidebar";
import { cn } from "@repo/ui/lib/utils";
import { NotificationBell } from "@/components/pages/panel/notifications/notification-bell";

/**
 * The panel's top bar. One copy.
 *
 * This markup existed **seven times** — the five `refine-ui/views/*-view.tsx`
 * wrappers plus hand-rolled copies in `/settings` and `/account` — which is why
 * there was nowhere to put something every panel screen should have. The only part
 * that ever differed between them was the breadcrumb, which is `children`.
 *
 * The right-hand rail is fixed rather than a slot, because "notifications live in
 * the same corner on every screen" is the whole property being bought; a slot each
 * page could forget would give it up. `actions` is there for the page-specific
 * controls that will eventually want to sit beside the bell — note that
 * `EditViewHeader`'s existing `actionsSlot` is a *second row* and deliberately
 * stays where it is.
 */
export function PanelHeader({
  children,
  actions,
  className,
}: PropsWithChildren<{ actions?: ReactNode; className?: string }>) {
  return (
    <header
      className={cn(
        "flex h-16 shrink-0 items-center gap-2 transition-[width,height] border-b ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-[orientation=vertical]:h-4"
        />
        {children}
      </div>
      <div className="flex shrink-0 items-center gap-1 px-4">
        {actions}
        <NotificationBell />
      </div>
    </header>
  );
}

PanelHeader.displayName = "PanelHeader";
