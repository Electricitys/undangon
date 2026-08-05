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
  useRef,
} from "react";
import { LoadingPage } from "../loading-page";
import SessionKeeper from "@/components/pages/panel/session-keeper";
import { ReloginDialog } from "@/components/pages/panel/relogin-dialog";
import { SpaceProvider } from "@/components/providers/space-provider";
import {
  markSessionActive,
  markSessionExpired,
  useSessionStatus,
} from "@/components/providers/session-store";

export default function AuthRouteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const activeAuthProvider = useActiveAuthProvider();
  const hasAuthProvider = Boolean(activeAuthProvider?.isProvided);
  const parsed = useParsed();
  const go = useGo();

  // Tracks whether we were ever authenticated in this mount. Once true, a later
  // auth drop is treated as a mid-session expiry (show in-place re-login) rather
  // than an initial-guard failure (redirect to /login).
  const wasAuthenticated = useRef(false);

  const {
    isLoading,
    data: { authenticated: isAuthenticated } = {},
  } = useIsAuthenticated();

  const pathname = `${parsed.pathname}`.replace(/(\?.*|#.*)$/, "");

  useEffect(() => {
    if (!hasAuthProvider || isLoading) return;

    if (isAuthenticated) {
      wasAuthenticated.current = true;
      markSessionActive();
      return;
    }

    if (wasAuthenticated.current) {
      // Session dropped while the app was open → in-place re-login, no nav.
      markSessionExpired();
    } else if (pathname !== "/login") {
      go({ to: "/login", query: { to: pathname }, type: "replace" });
    }
  }, [hasAuthProvider, isLoading, isAuthenticated, pathname, go]);

  if (!hasAuthProvider) {
    return "No `auth-provider` found";
  }

  // Block only on the very first authentication check.
  if (isLoading && !wasAuthenticated.current) {
    return <LoadingPage label="Authenticating" />;
  }

  // Initial guard failed and we've never been authenticated → redirecting.
  if (!isAuthenticated && !wasAuthenticated.current) {
    return null;
  }

  return <UserContextProvider>{children}</UserContextProvider>;
}

const UserContext = createContext<{ user: User | null } | undefined>(undefined);

const UserContextProvider: FC<PropsWithChildren> = ({ children }) => {
  const { data: user, isLoading, refetch } = useGetIdentity<User>();
  const sessionStatus = useSessionStatus();

  // Retain the last known user so a transient identity loss during a mid-session
  // expiry does NOT unmount the page (which would discard unsaved editor work).
  const lastUser = useRef<User | null>(null);
  if (user) lastUser.current = user;
  const effectiveUser = user ?? lastUser.current;

  // Refetch identity on mount to ensure fresh state after login.
  useEffect(() => {
    refetch();
  }, [refetch]);

  if (isLoading && !effectiveUser) {
    return <LoadingPage description="Fetching user data" />;
  }
  if (!effectiveUser) return null;

  return (
    <UserContext.Provider value={{ user: effectiveUser }}>
      <SpaceProvider>{children}</SpaceProvider>
      <SessionKeeper />
      {sessionStatus === "expired" && <ReloginDialog />}
    </UserContext.Provider>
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
