"use client";

import {
  SidebarMenu as SBMenu,
  SidebarMenuButton,
} from "@repo/ui/components/ui/sidebar";
import { LogOutIcon } from "lucide-react";
import { useEditor, useEditorMaybe } from "@grapesjs/react";
import { useEditorCommandObserve } from "@repo/editor/hooks/use-editor-command-observe";

export function SidebarFooterMenu() {
  const cmdState = useEditorCommandObserve(["core:exit-project"]);
  return (
    <SBMenu>
      <SidebarMenuButton
        title="Exit Editor"
        tooltip={{
          children: "Exit Editor",
        }}
        onClick={() => {
          cmdState["core:exit-project"].run();
        }}
      >
        <LogOutIcon className="-scale-x-100" />
      </SidebarMenuButton>
    </SBMenu>
  );
}
