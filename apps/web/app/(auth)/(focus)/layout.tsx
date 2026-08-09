import { APP_NAME } from "@/components/constants";
import AuthRouteLayout from "@/components/pages/panel/auth-route";
import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";
import { requireAuth } from "@/components/providers/server-auth";
import { Toaster } from "@/components/refine-ui/notification/toaster";
import type { Metadata } from "next";

/**
 * A neutral fallback only. Each route in this group sets its own title — the
 * group holds more than one task now, and a layout-level "Upgrade" mislabelled
 * the join page.
 */
export const metadata: Metadata = {
  title: APP_NAME,
};

/**
 * Signed-in pages with **no sidebar and no navigation** — one task, finished or
 * abandoned deliberately.
 *
 * A third authenticated route group beside `(panel)` and `(panel-editor)`,
 * because the upgrade flow is neither: it needs the panel's theme and session
 * plumbing but must not offer the sidebar. Committing to a payment while the rest
 * of the app is one click away is how people end up with a half-finished order
 * and no idea what they owe.
 *
 * Guarded server-side like its siblings — `AuthRouteLayout` is client-side and
 * renders before it can redirect.
 */
export default async function FocusLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await requireAuth();

  return (
    <ThemeProvider defaultTheme="system" storageKey="rf-ui-theme">
      <AuthRouteLayout>
        <div className="bg-background min-h-svh">{children}</div>
        <Toaster />
      </AuthRouteLayout>
    </ThemeProvider>
  );
}
