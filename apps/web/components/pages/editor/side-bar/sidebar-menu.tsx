"use client";

import {
  SidebarGroup,
  SidebarMenu as SBMenu,
  SidebarMenuButton,
} from "@repo/ui/components/ui/sidebar";
import { Grid2X2Icon, Layers3Icon, VariableIcon } from "lucide-react";
import { useLeftSidebarContext } from "./left-sidebar-provider";

export function SidebarMenu() {
  const { toggle, isSelected } = useLeftSidebarContext();
  return (
    <SidebarGroup>
      <SBMenu>
        <SidebarMenuButton
          title="Layers"
          isActive={isSelected("layers")}
          onClick={() => {
            toggle("layers");
          }}
        >
          <Layers3Icon />
        </SidebarMenuButton>
        <SidebarMenuButton
          title="Blocks"
          isActive={isSelected("blocks")}
          onClick={() => {
            toggle("blocks");
          }}
        >
          <Grid2X2Icon />
        </SidebarMenuButton>
        <SidebarMenuButton
          title="Data Sources"
          isActive={isSelected("data-sources")}
          onClick={() => {
            toggle("data-sources");
          }}
        >
          <VariableIcon />
        </SidebarMenuButton>
      </SBMenu>
    </SidebarGroup>
  );
}
