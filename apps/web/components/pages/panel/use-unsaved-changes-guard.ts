"use client";

import { useEffect } from "react";

/**
 * Warns before losing unsaved form state.
 *
 * Covers the two ways work disappears: closing or reloading the tab
 * (`beforeunload`, the browser's own dialog), and clicking a link inside the
 * app. The second is handled by intercepting clicks in the capture phase rather
 * than by hooking the router — Next's App Router exposes no navigation-blocking
 * API, and patching `history.pushState` to fake one is the kind of trick that
 * breaks on an upgrade.
 *
 * Deliberately not covered: the browser back button. It cannot be intercepted
 * without pushing a decoy history entry, which corrupts the back stack for
 * everyone who wasn't editing anything.
 */
export const useUnsavedChangesGuard = (
  dirty: boolean,
  message = "You have unsaved changes. Leave this page and lose them?",
) => {
  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Modern browsers show their own copy and ignore ours, but assigning
      // `returnValue` is still what triggers the dialog.
      event.returnValue = "";
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      // A new tab leaves this page — and its form state — intact.
      if (anchor.target && anchor.target !== "_self") return;

      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, message]);
};
