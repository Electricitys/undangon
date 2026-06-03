"use client";

import { User } from "@/components/providers/payload-types";
import {
  useActiveAuthProvider,
  useGetIdentity,
  useGo,
  useIsAuthenticated,
  useParsed,
} from "@refinedev/core";
import {
  createContext,
  FC,
  PropsWithChildren,
  useContext,
  useEffect,
} from "react";
import { LoadingPage } from "../loading-page";

export default function AuthRouteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const redirectOnFail = true;
  const activeAuthProvider = useActiveAuthProvider();
  const hasAuthProvider = Boolean(activeAuthProvider?.isProvided);
  const parsed = useParsed();
  const go = useGo();

  const {
    isLoading,
    data: {
      authenticated: isAuthenticatedStatus,
      redirectTo: authenticatedRedirect,
    } = {},
  } = useIsAuthenticated();

  const isAuthenticated = hasAuthProvider ? isAuthenticatedStatus : true;

  const appliedRedirect =
    typeof redirectOnFail === "string"
      ? redirectOnFail
      : (authenticatedRedirect as string | undefined) || "/login";

  const pathname = `${parsed.pathname}`.replace(/(\?.*|#.*)$/, "");

  // Handle redirection client-side if not authenticated
  // This hook is now called unconditionally before any early returns.
  useEffect(() => {
    if (
      hasAuthProvider &&
      !isLoading &&
      !isAuthenticated &&
      pathname !== "/login"
    ) {
      go({
        to: appliedRedirect,
        query: { to: pathname },
        type: "replace",
      });
    }
  }, [
    hasAuthProvider,
    isLoading,
    isAuthenticated,
    pathname,
    appliedRedirect,
    go,
  ]);

  if (!hasAuthProvider) {
    return "No `auth-provider` found";
  }

  if (isLoading) {
    return <LoadingPage label="Authenticating" />;
  }

  if (!isAuthenticated) {
    return null; // Or a smaller loading spinner while redirecting
  }

  return <UserContextProvider>{children}</UserContextProvider>;
}

const UserContext = createContext<{ user: User | null } | undefined>(undefined);

const UserContextProvider: FC<PropsWithChildren> = ({ children }) => {
  const { data: user, isLoading, refetch } = useGetIdentity<User>();

  // Refetch user identity on mount to ensure fresh state after login
  useEffect(() => {
    refetch();
  }, [refetch]);

  if (isLoading) return <LoadingPage description="Fetching user data" />;
  if (!user) return null;
  return (
    <UserContext.Provider value={{ user }}>{children}</UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("`useUser()` must be in <AuthRouteLayout/>");
  }
  return context;
};

export const WithUser: FC<PropsWithChildren> = ({ children }) => {
  const { user } = useUser();
  if (!user) return null;
  return children;
};
