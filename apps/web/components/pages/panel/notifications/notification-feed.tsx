"use client";

import Link from "next/link";
import { BellIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Separator } from "@repo/ui/components/ui/separator";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { NotificationRow } from "./notification-row";
import {
  useDismiss,
  useMarkAllRead,
  useMarkRead,
  useNotificationFeed,
} from "./use-notifications";

/**
 * The bell's popover body — the ten most recent notifications.
 *
 * `enabled` is threaded down to the query so nothing is fetched until the popover
 * opens; the polling in this feature is confined to the count.
 */
export function NotificationFeed({
  open,
  onNavigate,
}: {
  open: boolean;
  onNavigate?: () => void;
}) {
  const { notifications, total, isLoading } = useNotificationFeed({
    enabled: open,
  });
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const dismiss = useDismiss();

  const hasUnread = notifications.some((item) => item.status !== "read");

  return (
    <div className="flex w-[22rem] flex-col">
      <div className="flex items-center justify-between px-3 py-2">
        <p className="text-sm font-medium">Notifications</p>
        {hasUnread && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => void markAllRead()}
          >
            Mark all read
          </Button>
        )}
      </div>

      <Separator />

      {isLoading ? (
        <div className="flex flex-col gap-3 p-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="flex items-start gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <Empty className="border-0 py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BellIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing yet</EmptyTitle>
            <EmptyDescription>
              Orders and team activity will show up here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ScrollArea className="max-h-96">
          <div className="divide-y">
            {notifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onMarkRead={markRead}
                onDismiss={dismiss}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </ScrollArea>
      )}

      {total > notifications.length && (
        <>
          <Separator />
          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-none text-xs"
            asChild
            onClick={onNavigate}
          >
            <Link href="/notifications">View all {total}</Link>
          </Button>
        </>
      )}
    </div>
  );
}
