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
              /**
               * The rail is icon-only, and the tooltip is a Radix popup that
               * exists only while hovered — so without this the button had no
               * accessible name at all: nothing to announce, and nothing a test
               * could address it by.
               */
              aria-label={label || name}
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
