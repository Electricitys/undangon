"use client";

import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@repo/ui/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Separator } from "@repo/ui/components/ui/separator";
import { Breadcrumb } from "@/components/refine-ui/layout/breadcrumb";

export default function AppPanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  );
}
