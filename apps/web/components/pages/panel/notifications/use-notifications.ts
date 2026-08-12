"use client";

import { useCallback } from "react";
import {
  useCustomMutation,
  useDelete,
  useGetIdentity,
  useInvalidate,
  useList,
  useUpdate,
} from "@refinedev/core";
import type { Notification, User } from "@/components/providers/payload-types";

/**
 * The panel's notification queries and mutations, in one place.
 *
 * Not for tidiness: **every mutation has to invalidate both the feed and the
 * badge**, and they are two separate `useList` calls against the same resource.
 * Getting that wrong shows up as a count that stays stale after you have read
 * something, which is the single most obvious way for this feature to look broken.
 * One `invalidate({ resource: "notifications", invalidates: ["list"] })` covers
 * both.
 *
 * (`space-provider.tsx` notes that `useInfiniteList` surfaces need
 * `"resourceAll"` rather than `"list"`. These are plain lists, so `"list"` is
 * right — check that note before adding an infinite feed.)
 *
 * Naming: this directory is `notifications` (plural) and holds *persisted* rows.
 * `components/refine-ui/notification/` (singular) is Refine's transient toast
 * provider and is a different thing entirely.
 */

const RESOURCE = "notifications";

/** How often the badge re-checks. See `useUnreadCount`. */
export const UNREAD_POLL_MS = 60_000;

export const useNotificationsInvalidate = () => {
  const invalidate = useInvalidate();
  return useCallback(
    () => invalidate({ resource: RESOURCE, invalidates: ["list"] }),
    [invalidate]
  );
};

/**
 * The unread count for the bell badge.
 *
 * Served by the collection's own list endpoint rather than a bespoke
 * `/unread-count`: `pageSize: 1` with an id-only projection makes `total` the
 * exact answer in one round trip and a one-document payload, and
 * `canReadNotification` is the whole authorization. A handler would have to
 * re-implement that.
 *
 * **There is no realtime anywhere in this app** — no `liveProvider`, no socket. So
 * this polls, and a notification can be up to `UNREAD_POLL_MS` late. 60 seconds
 * rather than 30 because this is not a chat app and the interval multiplies by
 * every open tab of every signed-in user. `refetchIntervalInBackground: false`
 * stops a hidden tab polling at all, and TanStack's default
 * `refetchOnWindowFocus` covers coming back to it — which is what
 * `session-keeper.tsx` hand-rolls with listeners, because it drives an auth check
 * rather than a query and had nothing to hang an interval on.
 */
export const useUnreadCount = () => {
  const { data: identity } = useGetIdentity<User>();

  const { result, query } = useList<Notification>({
    resource: RESOURCE,
    filters: [{ field: "status", operator: "eq", value: "unread" }],
    pagination: { currentPage: 1, pageSize: 1 },
    sorters: [{ field: "createdAt", order: "desc" }],
    meta: { select: { id: true }, depth: 0 },
    queryOptions: {
      enabled: identity?.id != null,
      refetchInterval: UNREAD_POLL_MS,
      refetchIntervalInBackground: false,
      staleTime: UNREAD_POLL_MS / 2,
    },
  });

  return { count: result?.total ?? 0, isLoading: query.isLoading };
};

/**
 * The feed itself.
 *
 * `enabled` is passed from the bell's popover state, so the list is fetched when
 * somebody opens it and never polled — only the count above is on a timer.
 */
export const useNotificationFeed = ({
  enabled = true,
  pageSize = 10,
  currentPage = 1,
  unreadOnly = false,
}: {
  enabled?: boolean;
  pageSize?: number;
  currentPage?: number;
  unreadOnly?: boolean;
} = {}) => {
  const { data: identity } = useGetIdentity<User>();

  const { result, query } = useList<Notification>({
    resource: RESOURCE,
    filters: unreadOnly
      ? [{ field: "status", operator: "eq", value: "unread" }]
      : [],
    pagination: { currentPage, pageSize },
    sorters: [{ field: "createdAt", order: "desc" }],
    // `depth: 0` matters more than it looks. `recipient` is always the signed-in
    // user, so populating it costs a join per row and ships their whole record —
    // sessions included — twenty times over, to render a title and a timestamp.
    meta: { depth: 0 },
    queryOptions: { enabled: enabled && identity?.id != null },
  });

  return {
    notifications: (result?.data ?? []) as Notification[],
    total: result?.total ?? 0,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
  };
};

/**
 * Mark one read.
 *
 * A plain `PATCH` on the collection, which has *more* enforcement than a custom
 * endpoint would: `canUpdateNotification` restricts the row to its recipient, and
 * every field except `status` is immutable after create.
 */
export const useMarkRead = () => {
  const { mutateAsync } = useUpdate<Notification>();
  const invalidate = useNotificationsInvalidate();

  return useCallback(
    async (id: number) => {
      await mutateAsync({
        resource: RESOURCE,
        id,
        values: { status: "read" },
        successNotification: false,
        errorNotification: false,
        invalidates: [],
      });
      await invalidate();
    },
    [mutateAsync, invalidate]
  );
};

/**
 * Mark every unread one read.
 *
 * The one custom endpoint in the feature, because it is a bulk write and Payload's
 * REST bulk update takes a client-supplied `where` — the handler builds the filter
 * from the authenticated user instead. See `notifications-read-all.ts`.
 */
export const useMarkAllRead = () => {
  const { mutateAsync } = useCustomMutation<{ updated: number }>();
  const invalidate = useNotificationsInvalidate();

  return useCallback(async () => {
    await mutateAsync({
      url: "/notifications/read-all",
      method: "post",
      values: {},
      successNotification: false,
      errorNotification: false,
    });
    await invalidate();
  }, [mutateAsync, invalidate]);
};

/** Dismiss — a real delete, scoped to the recipient by `canDeleteNotification`. */
export const useDismiss = () => {
  const { mutateAsync } = useDelete<Notification>();
  const invalidate = useNotificationsInvalidate();

  return useCallback(
    async (id: number) => {
      await mutateAsync({
        resource: RESOURCE,
        id,
        successNotification: false,
        errorNotification: false,
        invalidates: [],
      });
      await invalidate();
    },
    [mutateAsync, invalidate]
  );
};
