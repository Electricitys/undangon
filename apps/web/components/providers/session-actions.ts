"use client";

import { clientSDK } from "@/components/providers/client-sdk";
import {
  clearStoredExpiry,
  setStoredExpiry,
} from "@/components/providers/auth-storage";
import { markSessionActive } from "@/components/providers/session-store";

export type AuthResult = { success: boolean; error?: Error };

/**
 * Signs a user in against Payload and records the new expiry. Shared by the
 * authProvider's `login` and the in-place re-login dialog so both stay in sync.
 * Accepts an email or a username (the field is chosen by the presence of "@").
 */
export const authenticate = async (
  identifier: string,
  password: string,
): Promise<AuthResult> => {
  try {
    // Payload's login endpoint accepts either an email or a username in this
    // field (loginWithUsername + allowEmailLogin); the SDK type only models
    // email, so we cast.
    const data = (
      identifier.includes("@")
        ? { email: identifier, password }
        : { username: identifier, password }
    ) as unknown as { email: string; password: string };

    const res = (await clientSDK().login(
      { collection: "users", data },
      { credentials: "include" },
    )) as { exp?: number; errors?: { message: string }[] };

    if (res?.errors?.length) {
      return { success: false, error: new Error(res.errors[0]?.message) };
    }

    setStoredExpiry(res?.exp);
    markSessionActive();
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: new Error(
        (err as { message?: string })?.message ||
          "Invalid email/username or password.",
      ),
    };
  }
};

/**
 * Extends the session by exchanging the current (still-valid) token for a fresh
 * one. Concurrent callers share one in-flight request. Returns false when the
 * token can no longer be refreshed (fully expired / revoked) — the caller then
 * treats the session as ended.
 */
export const refreshSession = async (): Promise<boolean> => {
  const key = "__undangon_refreshPromise";
  const g = globalThis as Record<string, unknown>;

  if (!g[key]) {
    g[key] = clientSDK()
      .refreshToken({ collection: "users" }, { credentials: "include" })
      .finally(() => {
        delete g[key];
      });
  }

  try {
    const res = (await g[key]) as {
      refreshedToken?: string;
      exp?: number;
      errors?: unknown;
    };
    if (!res?.refreshedToken || res.errors) return false;
    setStoredExpiry(res.exp);
    return true;
  } catch {
    return false;
  }
};

/** Clears the local session state (used on logout / unrecoverable expiry). */
export const endSession = () => {
  clearStoredExpiry();
};
