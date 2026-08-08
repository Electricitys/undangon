import { ReactElement } from "react";
import { APP_NAME } from "@/components/constants";

/**
 * The free-plan badge on a published page.
 *
 * Rendered *outside* the project markup rather than injected into it, on
 * purpose: the GrapesJS project is the customer's document and the badge is the
 * platform's, so mixing them would put a plan-dependent node into a saved
 * project — where the next editor save would either strip it or, worse, persist
 * it after the customer upgraded.
 *
 * It is a link, because an unattributed badge is just clutter; that link is the
 * only thing the free tier is actually paying with.
 */
export function Watermark(): ReactElement {
  return (
    <a
      href="/welcome"
      target="_blank"
      rel="noopener"
      data-undangon-watermark=""
      // Inline styles, not Tailwind: the published page is raw HTML injected via
      // `dangerouslySetInnerHTML` and carries only the project's own CSS — no
      // Tailwind preflight, no utility classes.
      style={{
        position: "fixed",
        zIndex: 2147483000,
        right: "12px",
        bottom: "12px",
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 12px",
        borderRadius: "9999px",
        border: "1px solid rgba(255,255,255,0.35)",
        background: "rgba(17,17,17,0.72)",
        backdropFilter: "blur(6px)",
        color: "#fff",
        font: "500 12px/1 ui-sans-serif, system-ui, -apple-system, sans-serif",
        letterSpacing: "0.01em",
        textDecoration: "none",
        boxShadow: "0 2px 10px rgba(0,0,0,0.25)",
      }}
    >
      <span aria-hidden style={{ opacity: 0.7 }}>✦</span>
      <span>Dibuat dengan {APP_NAME}</span>
    </a>
  );
}
