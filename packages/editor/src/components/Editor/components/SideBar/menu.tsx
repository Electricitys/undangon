"use client";

import {
  SidebarGroup,
  SidebarMenu as SBMenu,
  SidebarMenuButton,
} from "@repo/ui/components/ui/sidebar";
import { RectangleCircleIcon } from "lucide-react";
import { useEditorSidebarContext } from "./provider";

export function SidebarMenu() {
  const { toggle, isSelected, plugins } = useEditorSidebarContext();

  return (
    <SidebarGroup>
      <SBMenu>
        {plugins.map(({ name, label, icon }) => {
          const Icon = icon || <RectangleCircleIcon />;
          return (
            <SidebarMenuButton
              key={name}
              tooltip={{
                children: label || name,
              }}
              isActive={isSelected(name)}
              onClick={() => toggle(name)}
            >
              {Icon}
            </SidebarMenuButton>
          );
        })}
      </SBMenu>
    </SidebarGroup>
  );
}
