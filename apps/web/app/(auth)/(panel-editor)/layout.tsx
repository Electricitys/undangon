import { APP_DESCRIPTION, APP_NAME } from "@/components/constants";
import AuthRouteLayout from "@/components/pages/panel/auth-route";
import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";
import { requireAuth } from "@/components/providers/server-auth";
import { Metadata } from "next";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: APP_NAME || "Editor - Undangon",
  description: APP_DESCRIPTION || "Digital Invitation",
};

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The editor route group had no server guard at all — only the client-side
  // `AuthRouteLayout`, which renders before it can redirect. Match `(panel)`.
  await requireAuth();

  return (
    <ThemeProvider defaultTheme="light" storageKey="rf-ui-theme">
      <AuthRouteLayout>
        {children}
        <Toaster />
      </AuthRouteLayout>
    </ThemeProvider>
  );
}
