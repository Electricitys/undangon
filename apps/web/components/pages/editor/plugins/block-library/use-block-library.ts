"use client";

import { useMemo, useState } from "react";
import { useCustom } from "@refinedev/core";
import { useSpace } from "@/components/providers/space-provider";
import { BLOCK_ROLE_LABELS } from "@/components/constants";
import type { BlockLibraryResponse, BlockLibraryRow } from "./types";

/**
 * Where a role sits in the reading order of an invitation. Read off
 * `BLOCK_ROLE_LABELS`' key order rather than imported from the API's
 * `BLOCK_ROLE_ORDER`: that constant is the server-side copy, and its own
 * docstring names this map as the web-side mirror kept in the same order. An
 * unknown role — one the server learned about before this app did — sinks to the
 * bottom instead of silently heading the list.
 */
const ROLE_ORDER = Object.keys(BLOCK_ROLE_LABELS);

const roleRank = (role: string): number => {
  const index = ROLE_ORDER.indexOf(role);
  return index < 0 ? Number.MAX_SAFE_INTEGER : index;
};

export type LibraryFilters = {
  search: string;
  role: string | null;
  model: string | null;
  mineOnly: boolean;
};

const EMPTY_FILTERS: LibraryFilters = {
  search: "",
  role: null,
  model: null,
  mineOnly: false,
};

/**
 * The library feed, grouped for the panel.
 *
 * Filtering happens server-side rather than over a fetched-once list, because
 * `access` is resolved per row against the *active space* — a client-side filter
 * would go stale the moment somebody switched teams or bought something, and
 * "why is this still locked" is the worst possible first impression of a shop.
 */
export const useBlockLibrary = () => {
  const { activeTeamId } = useSpace();
  const [filters, setFilters] = useState<LibraryFilters>(EMPTY_FILTERS);

  const query = useMemo(() => {
    const params: Record<string, string> = { limit: "120" };
    if (activeTeamId) params.teamId = String(activeTeamId);
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.role) params.role = filters.role;
    if (filters.model) params.model = filters.model;
    if (filters.mineOnly) params.mine = "1";
    return params;
  }, [activeTeamId, filters]);

  const { result, query: request } = useCustom<BlockLibraryResponse>({
    url: "/blocks/library",
    method: "get",
    config: { query },
  });

  const docs = result?.data?.docs ?? [];

  /**
   * Grouped by role, in **the reading order of an invitation** — cover, then the
   * bits after it, with `other` last. That order is `BLOCK_ROLE_LABELS`' key
   * order, which mirrors `BLOCK_ROLES` in `apps/api/src/collections/Blocks/roles.ts`
   * and is documented there as being the display order for exactly this panel.
   *
   * It used to be whatever order the roles happened to arrive in — `-updatedAt`,
   * so the sections themselves reshuffled every time a designer saved anything.
   * A library you cannot form a habit in is a library nobody browses, which is
   * the thing `roles.ts` closed the enum to avoid. Roles with nothing in them
   * still never render.
   */
  const groups = useMemo(() => {
    const map = new Map<string, BlockLibraryRow[]>();
    for (const row of docs) {
      const key = row.role ?? "other";
      const bucket = map.get(key);
      if (bucket) bucket.push(row);
      else map.set(key, [row]);
    }
    return Array.from(map).sort(([a], [b]) => roleRank(a) - roleRank(b));
  }, [docs]);

  return {
    docs,
    groups,
    filters,
    setFilters: (patch: Partial<LibraryFilters>) =>
      setFilters((prev) => ({ ...prev, ...patch })),
    resetFilters: () => setFilters(EMPTY_FILTERS),
    isLoading: request.isLoading,
    isError: request.isError,
    refetch: request.refetch,
    activeTeamId,
  };
};
