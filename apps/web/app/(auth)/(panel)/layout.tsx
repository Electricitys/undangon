"use server";

import {
  APP_DESCRIPTION,
  APP_NAME,
  PAYLOAD_TOKEN_KEY,
} from "@/components/constants";
import AuthRouteLayout from "@/components/pages/panel/auth-route";
import AppPanelLayout from "@/components/pages/panel/layout";
import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";
import { CookieToken } from "@/components/types";
import { decodeJWTUnsafe } from "@/components/utils/decodeJWTUnsafe";
import { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// export const metadata: Metadata = {
//   title: APP_NAME || "Panel - Undangon",
//   description: APP_DESCRIPTION || "Digital Invitation",
// };

export default async function PanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);
  const parsed = decodeJWTUnsafe(token?.value) as CookieToken | null;

  if (!parsed || Date.now() / 1000 > parsed.exp) {
    return redirect("/login");
  }

  return (
    <ThemeProvider defaultTheme="system" storageKey="rf-ui-theme">
      <AuthRouteLayout>
        <AppPanelLayout>{children}</AppPanelLayout>
      </AuthRouteLayout>
    </ThemeProvider>
  );
}
