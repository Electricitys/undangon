"use client";

import * as React from "react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenuButton,
} from "@repo/ui/components/ui/sidebar";
import { AppIcon } from "@repo/editor/components/AppIcon/index";
import { SidebarMenu } from "./menu";
import { SidebarFooterMenu } from "./footer";
import { WithEditor } from "@grapesjs/react";

export function EditorSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenuButton
          size="lg"
          className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
        >
          <AppIcon className="mr-2" />
        </SidebarMenuButton>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu />
      </SidebarContent>
      <SidebarFooter>
        <WithEditor>
          <SidebarFooterMenu />
        </WithEditor>
      </SidebarFooter>
    </Sidebar>
  );
}
