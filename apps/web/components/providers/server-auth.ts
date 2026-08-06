import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DataProvider } from "@refinedev/core";
import { ACTIVE_SPACE_KEY, PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { CookieToken } from "@/components/types";
import { decodeJWTUnsafe } from "@/components/utils/decodeJWTUnsafe";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";
import { checkRBAC } from "@/components/providers/utils/check-rbac";

/** Raw Payload JWT from the HttpOnly cookie, or undefined if absent. */
export const getServerToken = async (): Promise<string | undefined> => {
  const store = await cookies();
  return store.get(PAYLOAD_TOKEN_KEY)?.value;
};

/** The active space (team id) from the cookie, for scoping SSR data fetches. */
export const getActiveSpace = async (): Promise<number | null> => {
  const store = await cookies();
  const raw = store.get(ACTIVE_SPACE_KEY)?.value;
  const id = raw ? Number(raw) : NaN;
  return Number.isFinite(id) ? id : null;
};

/**
 * Decoded, non-expired session payload, or null. The signature is NOT verified
 * here (that's Payload's job on each request) — this is a cheap gate to avoid
 * rendering authed UI / making calls we know will 401.
 */
export const getServerUser = async (): Promise<CookieToken | null> => {
  const token = await getServerToken();
  const parsed = decodeJWTUnsafe(token) as CookieToken | null;
  if (!parsed || Date.now() / 1000 > parsed.exp) return null;
  return parsed;
};

/**
 * Server-side auth gate for protected layouts/pages. Redirects to /login
 * (optionally preserving a return path) when there is no valid session.
 */
export const requireAuth = async (returnTo?: string): Promise<CookieToken> => {
  const user = await getServerUser();
  if (!user) {
    redirect(returnTo ? `/login?to=${encodeURIComponent(returnTo)}` : "/login");
  }
  return user;
};

/**
 * Server-side *role* gate, layered on {@link requireAuth}. Roles ride in the JWT
 * (`saveToJWT` on the Users collection), so this costs no extra request.
 *
 * Without this, role differentiation was cosmetic: `nav-main.tsx` hid the
 * Templates menu item from customers, but `/templates/*` was still reachable by
 * typing the URL. Payload's access control still has the last word on the data —
 * this just stops us rendering a panel the user has no business seeing.
 *
 * Unauthenticated → /login (preserving `returnTo`). Authenticated but
 * under-privileged → `fallback`, because bouncing them to login would be a dead
 * end: logging in again changes nothing.
 */
export const requireRole = async (
  allowedRoles: string[],
  opts?: { returnTo?: string; fallback?: string },
): Promise<CookieToken> => {
  const user = await requireAuth(opts?.returnTo);
  if (!checkRBAC((user.roles ?? []) as string[], allowedRoles)) {
    redirect(opts?.fallback ?? "/dashboard");
  }
  return user;
};

/**
 * A server data provider authenticated as the current user (their JWT), so SSR
 * fetches honor per-user access control instead of a shared service API key.
 * Redirects to /login when unauthenticated.
 */
/**
 * Like {@link authedServerClient} but returns null instead of redirecting, for
 * places where a redirect is inappropriate (e.g. `generateMetadata`, or a page
 * that prefers to 404 rather than bounce to login).
 */
export const optionalAuthedServerClient = async (): Promise<DataProvider | null> => {
  const user = await getServerUser();
  if (!user) return null;
  const token = await getServerToken();
  return serverDataProvider({ jwt: token });
};

export const authedServerClient = async (
  returnTo?: string,
): Promise<DataProvider> => {
  // Reject missing OR expired sessions before we ever call Payload with a token
  // we know is dead (which would 401 and crash the page).
  const user = await getServerUser();
  if (!user) {
    redirect(returnTo ? `/login?to=${encodeURIComponent(returnTo)}` : "/login");
  }
  const token = await getServerToken();
  return serverDataProvider({ jwt: token });
};
