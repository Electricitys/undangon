"use client";

import {
  SidebarGroup,
  SidebarMenu as SBMenu,
  SidebarMenuButton,
} from "@repo/ui/components/ui/sidebar";
import {
  Grid2X2Icon,
  Layers3Icon,
  LogOutIcon,
  PlusSquareIcon,
  VariableIcon,
} from "lucide-react";
import { useLeftSidebarContext } from "./left-sidebar-provider";
import { useEditor, useEditorMaybe } from "@grapesjs/react";

export function SidebarFooterMenu() {
  const editor = useEditorMaybe();
  const handleCommandButton = (cmd: string) => {
    if (!editor) return;
    editor.Commands.run(cmd);
  };
  return (
    <SBMenu>
      <SidebarMenuButton
        title="Exit Editor"
        tooltip={{
          children: "Exit Editor",
        }}
        onClick={() => {
          handleCommandButton("core:exit-project");
        }}
      >
        <LogOutIcon className="-scale-x-100" />
      </SidebarMenuButton>
    </SBMenu>
  );
}
