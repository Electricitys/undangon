"use client";

import { useEffect, useRef } from "react";
import { useIsAuthenticated } from "@refinedev/core";
import { getStoredExpiry } from "@/components/providers/auth-storage";

/** How often to evaluate whether a proactive refresh is due. */
const CHECK_INTERVAL_MS = 30_000;
/** Refresh once the token is within this many seconds of expiry. */
const REFRESH_SKEW_SECONDS = 90;

/**
 * Keeps an active session alive and re-verifies it after inactivity. While the
 * tab is open it re-checks shortly before the token expires (so an in-use
 * session auto-refreshes), and it re-checks whenever the user returns to the
 * tab. The actual refresh + expiry handling lives in the authProvider's
 * `check`; this component only decides *when* to trigger it. Renders nothing.
 */
export default function SessionKeeper() {
  const { refetch } = useIsAuthenticated();
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;

  useEffect(() => {
    const tick = () => {
      const exp = getStoredExpiry();
      const nowSec = Math.floor(Date.now() / 1000);
      if (!exp || nowSec >= exp - REFRESH_SKEW_SECONDS) {
        refetchRef.current?.();
      }
    };
    const intervalId = window.setInterval(tick, CHECK_INTERVAL_MS);

    const onFocus = () => {
      if (document.visibilityState !== "hidden") refetchRef.current?.();
    };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return null;
}
