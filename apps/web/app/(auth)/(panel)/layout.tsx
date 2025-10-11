"use client";

import AuthRouteLayout from "@/components/pages/panel/auth-route";
import AppPanelLayout from "@/components/pages/panel/layout";
import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";

export default function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ThemeProvider defaultTheme="system" storageKey="rf-ui-theme">
      <AuthRouteLayout>
        <AppPanelLayout>{children}</AppPanelLayout>
      </AuthRouteLayout>
    </ThemeProvider>
  );
}
