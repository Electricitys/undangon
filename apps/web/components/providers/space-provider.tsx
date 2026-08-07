"use client";

import {
  createContext,
  FC,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useCustom, useInvalidate } from "@refinedev/core";
import { Team } from "@/components/providers/payload-types";
import { ACTIVE_SPACE_KEY } from "@/components/constants";

const readCookie = (name: string): string | undefined => {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`))
    ?.split("=")[1];
};

const writeCookie = (name: string, value: string) => {
  if (typeof document === "undefined") return;
  // 1 year; Lax so it rides same-origin navigations (the API is proxied here).
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

type SpaceContextValue = {
  teams: Team[];
  activeTeam: Team | null;
  personalTeam: Team | null;
  activeTeamId: number | null;
  isLoading: boolean;
  setActiveSpace: (id: number) => void;
  refetchTeams: () => void;
};

const SpaceContext = createContext<SpaceContextValue | undefined>(undefined);

/**
 * Loads the user's spaces (personal + teams) via `/teams/mine` — which also
 * self-heals a missing personal team — and tracks the active space in a cookie
 * so both the client and SSR agree. Switching invalidates content lists so they
 * refetch for the new space.
 */
export const SpaceProvider: FC<PropsWithChildren> = ({ children }) => {
  const invalidate = useInvalidate();
  const { result, query } = useCustom<{ docs?: Team[] }>({
    url: "/teams/mine",
    method: "get",
    queryOptions: {
      // This endpoint also provisions the personal team, so it should not be
      // re-run casually. Without a staleTime, crossing between the panel and
      // editor route groups (sibling subtrees → SpaceProvider remounts) refetches
      // every time, and the default retry:3 can multiply a single failure.
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  });
  const isLoading = query.isLoading;
  const refetch = query.refetch;

  const teams = useMemo<Team[]>(() => result?.data?.docs ?? [], [result]);
  const personalTeam = useMemo(
    () => teams.find((t) => t.isPersonal) ?? null,
    [teams],
  );

  const [activeId, setActiveId] = useState<number | null>(null);

  // Initialize the active space from the cookie once teams are known, falling
  // back to the personal team.
  useEffect(() => {
    if (!teams.length) return;
    setActiveId((prev) => {
      if (prev && teams.some((t) => t.id === prev)) return prev;
      const fromCookie = Number(readCookie(ACTIVE_SPACE_KEY));
      const valid = teams.find((t) => t.id === fromCookie);
      return (valid ?? personalTeam ?? teams[0])?.id ?? null;
    });
  }, [teams, personalTeam]);

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeId) ?? personalTeam ?? null,
    [teams, activeId, personalTeam],
  );

  const setActiveSpace = (id: number) => {
    writeCookie(ACTIVE_SPACE_KEY, String(id));
    setActiveId(id);
    // Everything scoped to a space has to refetch, `media` included — the asset
    // library filters on the active team, so keeping its cache would show the
    // previous space's uploads.
    //
    // Media uses `resourceAll` because its surfaces are `useInfiniteList`, which
    // Refine keys under `action("infinite")`; `invalidates: ["list"]` only busts
    // `action("list")` and would be a no-op here. Invitations and templates are
    // plain lists, so "list" is correct for them.
    invalidate({ resource: "invitations", invalidates: ["list"] });
    invalidate({ resource: "templates", invalidates: ["list"] });
    invalidate({ resource: "media", invalidates: ["resourceAll"] });
  };

  const value: SpaceContextValue = {
    teams,
    activeTeam,
    personalTeam,
    activeTeamId: activeTeam?.id ?? null,
    isLoading,
    setActiveSpace,
    refetchTeams: refetch,
  };

  return (
    <SpaceContext.Provider value={value}>{children}</SpaceContext.Provider>
  );
};

export const useSpace = (): SpaceContextValue => {
  const ctx = useContext(SpaceContext);
  if (!ctx) {
    throw new Error("`useSpace()` must be used within <SpaceProvider/>");
  }
  return ctx;
};
