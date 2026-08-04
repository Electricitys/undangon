"use client";

/**
 * Client-side auth storage. We deliberately persist ONLY the token's expiry
 * timestamp (a non-sensitive number) — never the JWT itself. The JWT lives in
 * Payload's HttpOnly cookie, which JS cannot read and XSS cannot exfiltrate.
 * The stored expiry is used purely to schedule proactive refreshes.
 */
export const EXPIRE_KEY = "undangon-token-expire";

/** Legacy key that used to hold the raw JWT — cleared on sight (migration). */
const LEGACY_TOKEN_KEY = "undangon-token";

export const getStoredExpiry = (): number | undefined => {
  if (typeof window === "undefined") return undefined;
  const raw = localStorage.getItem(EXPIRE_KEY);
  const n = raw ? parseInt(raw, 10) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export const setStoredExpiry = (exp?: number) => {
  if (typeof window === "undefined" || !exp) return;
  localStorage.setItem(EXPIRE_KEY, String(exp));
};

export const clearStoredExpiry = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem(EXPIRE_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
};
