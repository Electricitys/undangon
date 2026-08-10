"use client";

import { useMemo, useState } from "react";
import { useCustom } from "@refinedev/core";
import { useSpace } from "@/components/providers/space-provider";
import type { BlockLibraryResponse, BlockLibraryRow } from "./types";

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
   * Grouped by role, in the order the roles arrive from the server — which is
   * `-updatedAt`, so a designer's newest work heads its own section. Roles with
   * nothing in them never render.
   */
  const groups = useMemo(() => {
    const map = new Map<string, BlockLibraryRow[]>();
    for (const row of docs) {
      const key = row.role ?? "other";
      const bucket = map.get(key);
      if (bucket) bucket.push(row);
      else map.set(key, [row]);
    }
    return Array.from(map);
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
