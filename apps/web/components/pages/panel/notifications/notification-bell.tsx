"use client";

import { useState } from "react";
import { useGetIdentity } from "@refinedev/core";
import { BellIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import type { User } from "@/components/providers/payload-types";
import { NotificationFeed } from "./notification-feed";
import { useUnreadCount } from "./use-notifications";

/**
 * The bell, and the only entry point the panel advertises.
 *
 * Lives in `PanelHeader`, so it is on every panel screen in the same corner. Not in
 * the sidebar: `AppSidebar` is `collapsible="icon"`, so a bell there is either an
 * icon with no room for a count or an item *inside* a dropdown — and a badge you
 * have to open a menu to see is not a badge. (`nav-user.tsx` still links to
 * `/notifications` as a second door; it just is not where the count lives.)
 *
 * `useGetIdentity` rather than `useUser()` deliberately: this renders from
 * `PanelHeader`, which the view wrappers use, and `useUser` throws outside
 * `AuthRouteLayout`. Returning `null` until an identity resolves also keeps the
 * header from flashing a zeroed bell during the first paint.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data: identity } = useGetIdentity<User>();
  const { count } = useUnreadCount();

  if (!identity?.id) return null;

  const label = count > 0 ? `Notifications (${count} unread)` : "Notifications";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          className="relative size-8"
        >
          <BellIcon className="size-4" />
          {count > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium leading-4 text-primary-foreground"
              // Announced by the button's aria-label, so this is decoration.
              aria-hidden
            >
              {count > 9 ? "9+" : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <NotificationFeed open={open} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
