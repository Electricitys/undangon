"use client";

import type {
  AuthActionResponse,
  AuthProvider,
  CheckResponse,
  OnErrorResponse,
} from "@refinedev/core";
import type { User } from "./payload-types";
import { clientSDK } from "./client-sdk";
import { getStoredExpiry } from "./auth-storage";
import { authenticate, refreshSession, endSession } from "./session-actions";
import { markSessionExpired } from "./session-store";

/** Refresh this many seconds before the token actually expires. */
const REFRESH_SKEW_SECONDS = 60;

type LoginParams =
  | {
      provider: "local";
      email: string;
      password: string;
      rememberMe: boolean;
      redirectTo: string;
    }
  | { provider: "google"; redirectTo: string }
  | { provider: "github"; redirectTo: string };

type RegisterParams =
  | {
      provider: "local";
      username: string;
      email: string;
      password: string;
      /**
       * Where to land after the account exists — the register page passes the
       * `?to=` it was opened with, so a funnel that sent someone here (e.g. the
       * anonymous onboarding form) gets them back. Absent means the dashboard.
       */
      redirectTo?: string;
    }
  | { provider: "google"; redirectTo: string }
  | { provider: "github"; redirectTo: string };

const readErrorStatus = (error: unknown): number | undefined => {
  const e = error as {
    statusCode?: number;
    status?: number;
    response?: { status?: number };
  } | null;
  return e?.statusCode ?? e?.status ?? e?.response?.status;
};

export const authProvider = (): AuthProvider => {
  const client = clientSDK();
  const self = {
    login: async (params: LoginParams): Promise<AuthActionResponse> => {
      if (params.provider !== "local") {
        // OAuth providers are not wired up yet — surface a clear error.
        return {
          success: false,
          error: new Error(`"${params.provider}" login is not available yet.`),
        };
      }

      const res = await authenticate(params.email, params.password);
      if (!res.success) {
        return {
          success: false,
          error:
            res.error ??
            new Error("Invalid email/username or password."),
        };
      }

      return {
        success: true,
        redirectTo: params.redirectTo,
        successNotification: {
          message: "Login Successful",
          description: "You have successfully logged in.",
        },
      };
    },

    check: async (): Promise<CheckResponse> => {
      try {
        const exp = getStoredExpiry();
        const nowSec = Math.floor(Date.now() / 1000);

        // Fast path: token comfortably valid — no network call.
        if (exp && nowSec < exp - REFRESH_SKEW_SECONDS) {
          return { authenticated: true };
        }

        // Near/after expiry, or expiry unknown → try to extend the session.
        if (await refreshSession()) {
          return { authenticated: true };
        }

        // Refresh failed but a valid cookie may still exist (e.g. logged in on
        // another tab, expiry not yet cached locally) — confirm via /me.
        const me = await client
          .me({ collection: "users" }, { credentials: "include" })
          .catch(() => null);
        if (me?.user) {
          return { authenticated: true };
        }

        endSession();
        return { authenticated: false, redirectTo: "/login" };
      } catch {
        endSession();
        return { authenticated: false, redirectTo: "/login" };
      }
    },

    logout: async (): Promise<AuthActionResponse> => {
      try {
        await client.request({
          path: `/users/logout`,
          method: "POST",
          init: { credentials: "include" },
        });
      } catch {
        // Ignore network/logout errors — we clear local state regardless.
      }
      endSession();
      return { success: true, redirectTo: "/login" };
    },

    onError: async (error: unknown): Promise<OnErrorResponse> => {
      // A 401 mid-session means the token lapsed. Flag the session as expired so
      // the UI can offer an in-place re-login (preserving unsaved work) instead
      // of hard-navigating away. 403 = forbidden (re-login won't help) → ignore.
      if (readErrorStatus(error) === 401) {
        markSessionExpired();
      }
      return {};
    },

    register: async (params: RegisterParams): Promise<AuthActionResponse> => {
      if (params.provider !== "local") {
        return {
          success: false,
          error: new Error(`"${params.provider}" sign-up is not available yet.`),
        };
      }
      try {
        await client.create(
          {
            collection: "users",
            data: {
              email: params.email,
              username: params.username,
              password: params.password,
              roles: ["user"],
              collection: "users",
            },
          },
          { credentials: "include" },
        );

        // Creating a user does NOT log them in — Payload's create operation
        // returns the document and sets no token cookie; only `/users/login`
        // does. Without this, "Create Account" landed on a redirect the panel
        // layout immediately bounced back to /login, and the onboarding
        // funnel's resume step saw a signed-out visitor.
        const session = await authenticate(params.email, params.password);
        if (!session.success) {
          // The account exists but the sign-in failed (races, rate limits) —
          // send them to login rather than pretending, with the return path kept.
          return {
            success: true,
            redirectTo: `/login?to=${encodeURIComponent(params.redirectTo ?? "/dashboard")}`,
          };
        }

        return { success: true, redirectTo: params.redirectTo ?? "/dashboard" };
      } catch (err) {
        return {
          success: false,
          error: new Error(
            (err as { message?: string })?.message ||
              "Could not create your account.",
          ),
        };
      }
    },

    forgotPassword: async (): Promise<AuthActionResponse> => {
      // Not implemented server-side yet — report honestly rather than faking success.
      return {
        success: false,
        error: new Error("Password reset is not available yet."),
      };
    },

    updatePassword: async (): Promise<AuthActionResponse> => {
      return {
        success: false,
        error: new Error("Password update is not available yet."),
      };
    },

    getPermissions: async (): Promise<User["roles"]> => {
      const me = await client
        .me({ collection: "users" }, { credentials: "include" })
        .catch(() => null);
      return me?.user?.roles ?? [];
    },

    getIdentity: async (): Promise<User | null> => {
      const res = await client
        .me({ collection: "users" }, { credentials: "include" })
        .catch(() => null);
      return res?.user ?? null;
    },
  };

  return self;
};
