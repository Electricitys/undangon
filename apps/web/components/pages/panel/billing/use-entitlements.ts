"use client";

import { useCustom } from "@refinedev/core";
import type { EntitlementsResponse } from "./types";

/**
 * What a space is allowed, from `GET /teams/:id/entitlements`.
 *
 * Exists because the two sidebar components both need it — the switcher shows the
 * plan name, the user menu decides whether to offer an upgrade — and two copies of
 * the same `useCustom` in one component tree is how the call drifts. Refine keys
 * `useCustom` by url, so both callers (and `/billing`, which fetches the same url)
 * share one cache entry and one request.
 *
 * Deliberately narrow: the six other ad-hoc call sites are left alone rather than
 * migrated as a side effect of a sidebar change.
 */
export const useEntitlements = (teamId: number | null) => {
  const { result, query } = useCustom<EntitlementsResponse>({
    url: `/teams/${teamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: teamId != null },
  });

  return {
    /** The whole response — carries `isPersonal` and `usage` too. */
    data: result?.data ?? null,
    entitlements: result?.data?.entitlements ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
};
