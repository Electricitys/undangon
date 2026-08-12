"use client";

import { useState } from "react";
import Link from "next/link";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { BellIcon, HomeIcon } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/ui/breadcrumb";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import { PanelHeader } from "@/components/refine-ui/layout/panel-header";
import { NotificationRow } from "@/components/pages/panel/notifications/notification-row";
import {
  useDismiss,
  useMarkAllRead,
  useMarkRead,
  useNotificationFeed,
} from "@/components/pages/panel/notifications/use-notifications";

const PAGE_SIZE = 20;

/**
 * The full notification history.
 *
 * No `layout.tsx` and no `requireRole`: the panel layout's `requireAuth()` is the
 * only gate this needs, because `canReadNotification` already scopes every row to
 * its recipient — including for operators, who cannot read anyone else's.
 */
export default function NotificationsPage() {
  useDocumentTitle("Notifications | Undangon");

  const [tab, setTab] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);

  const { notifications, total, isLoading } = useNotificationFeed({
    pageSize: PAGE_SIZE,
    currentPage: page,
    unreadOnly: tab === "unread",
  });

  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const dismiss = useDismiss();

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4 pb-12">
      <PanelHeader>
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <Link href="/dashboard">
                <HomeIcon className="size-4" />
              </Link>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Notifications</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </PanelHeader>

      <div className="flex flex-col gap-4 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold">Notifications</h2>
            <p className="text-sm text-muted-foreground">
              Orders and team activity. Nothing here is emailed — see{" "}
              <Link href="/settings" className="underline underline-offset-4">
                settings
              </Link>
              .
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void markAllRead()}
          >
            Mark all read
          </Button>
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as "all" | "unread");
            // The filter changes what page 1 means, so a stale page number would
            // land on an empty list.
            setPage(1);
          }}
        >
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="unread">Unread</TabsTrigger>
          </TabsList>

          <TabsContent value={tab} className="mt-4">
            <div className="rounded-lg border">
              {isLoading ? (
                <div className="flex flex-col gap-4 p-4">
                  {[0, 1, 2, 3].map((key) => (
                    <div key={key} className="flex items-start gap-3">
                      <Skeleton className="size-8 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-3 w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : notifications.length === 0 ? (
                <Empty className="border-0 py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <BellIcon />
                    </EmptyMedia>
                    <EmptyTitle>
                      {tab === "unread" ? "Nothing unread" : "Nothing yet"}
                    </EmptyTitle>
                    <EmptyDescription>
                      {tab === "unread"
                        ? "You are all caught up."
                        : "Orders and team activity will show up here."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="divide-y">
                  {notifications.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onMarkRead={markRead}
                      onDismiss={dismiss}
                      className="px-4"
                    />
                  ))}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>

        {lastPage > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Page {page} of {lastPage}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= lastPage}
                onClick={() =>
                  setPage((current) => Math.min(lastPage, current + 1))
                }
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
