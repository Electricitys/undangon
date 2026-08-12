"use client";

import { useRouter } from "next/navigation";
import dayjs from "dayjs";
import {
  BellIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  UserPlusIcon,
  UsersIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import type { Notification } from "@/components/providers/payload-types";

/**
 * Icon per event kind.
 *
 * A client-side map, which is the reason `notifications.event` is a `text` column
 * rather than a Postgres enum: nothing on the server needs the closed set, and an
 * unknown value here degrades to a bell rather than breaking the row. See
 * `Notifications/statuses.ts`.
 */
const EVENT_ICON: Record<string, typeof BellIcon> = {
  order_received: BanknoteIcon,
  order_paid: CheckCircle2Icon,
  order_canceled: XCircleIcon,
  join_request_received: UserPlusIcon,
  join_request_decided: UsersIcon,
  team_member_added: UsersIcon,
};

export function NotificationRow({
  notification,
  onMarkRead,
  onDismiss,
  onNavigate,
  className,
}: {
  notification: Notification;
  onMarkRead: (id: number) => void | Promise<void>;
  onDismiss: (id: number) => void | Promise<void>;
  /** Called after a click resolves, so a popover can close itself. */
  onNavigate?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const Icon = EVENT_ICON[notification.event ?? ""] ?? BellIcon;
  const isUnread = notification.status !== "read";

  const handleClick = async () => {
    // Marked read before navigating, and awaited — not fire-and-forget. Reading a
    // notification and finding the badge still counting it is the bug people
    // notice, and the invalidation is what clears both the badge and the feed.
    if (isUnread) await onMarkRead(notification.id);
    onNavigate?.();
    if (notification.url) router.push(notification.url);
  };

  return (
    <div
      className={cn(
        "group relative flex items-start gap-3 px-3 py-3 text-left transition-colors",
        "hover:bg-muted/60",
        isUnread && "bg-muted/30",
        className
      )}
    >
      <button
        type="button"
        onClick={handleClick}
        className="flex min-w-0 flex-1 items-start gap-3 text-left"
      >
        <span
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
            isUnread
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
          )}
        >
          <Icon className="size-4" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span
              className={cn(
                "line-clamp-2 text-sm",
                isUnread ? "font-medium" : "text-muted-foreground"
              )}
            >
              {notification.title}
            </span>
            {isUnread && (
              <span
                aria-label="Unread"
                className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
              />
            )}
          </span>

          {notification.body && (
            <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
              {notification.body}
            </span>
          )}

          <span className="mt-1 block text-xs text-muted-foreground/80">
            {dayjs(notification.createdAt).fromNow()}
          </span>
        </span>
      </button>

      <Button
        variant="ghost"
        size="icon"
        aria-label="Dismiss"
        className="size-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        onClick={(event) => {
          event.stopPropagation();
          void onDismiss(notification.id);
        }}
      >
        <XIcon className="size-3.5" />
      </Button>
    </div>
  );
}
