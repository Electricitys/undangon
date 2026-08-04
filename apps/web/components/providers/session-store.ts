"use client";

import { useSyncExternalStore } from "react";

export type SessionStatus = "active" | "expired";

/**
 * Tiny external store for session liveness, readable/writable OUTSIDE React
 * (the authProvider's `onError`/`check` are not React) yet subscribable from
 * components via {@link useSessionStatus}. `expired` means "the session dropped
 * while the app is open" — the UI shows an in-place re-login instead of a hard
 * redirect, so unsaved work (e.g. editor state) is preserved.
 */
let status: SessionStatus = "active";
const listeners = new Set<() => void>();

const setStatus = (next: SessionStatus) => {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
};

export const markSessionExpired = () => setStatus("expired");
export const markSessionActive = () => setStatus("active");
export const getSessionStatus = () => status;

export const useSessionStatus = (): SessionStatus =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
    () => "active", // server snapshot
  );
