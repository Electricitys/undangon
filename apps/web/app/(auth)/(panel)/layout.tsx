import { APP_DESCRIPTION, APP_NAME } from "@/components/constants";
import AuthRouteLayout from "@/components/pages/panel/auth-route";
import AppPanelLayout from "@/components/pages/panel/layout";
import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";
import { requireAuth } from "@/components/providers/server-auth";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: `Panel - ${APP_NAME}`,
  description: APP_DESCRIPTION || "Digital Invitation",
};

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await requireAuth();

  return (
    <ThemeProvider defaultTheme="system" storageKey="rf-ui-theme">
      <AuthRouteLayout>
        <AppPanelLayout>{children}</AppPanelLayout>
      </AuthRouteLayout>
    </ThemeProvider>
  );
}
