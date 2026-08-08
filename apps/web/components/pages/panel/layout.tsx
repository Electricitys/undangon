"use client";

import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";

export default function AppPanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      {/*
        `min-w-0` is load-bearing. `SidebarInset` is a row flex item, so it
        defaults to `min-width: auto` and refuses to shrink below its content's
        min-content width — which means any page containing a wide table pushes
        the whole document sideways instead of scrolling inside its own box. The
        panel's own `overflow-x-auto` containers cannot fix that from the inside.
      */}
      <SidebarInset className="min-w-0">{children}</SidebarInset>
    </SidebarProvider>
  );
}
