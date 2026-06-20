"use client";

import {
  UndoIcon,
  RedoIcon,
  FullscreenIcon,
  SquareRoundCornerIcon,
  MagnetIcon,
} from "lucide-react";
import React from "react";
import TopbarButtons, { CommandButton } from "./top-bar-buttons";
import { useEditor } from "@grapesjs/react";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarGroup,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@repo/ui/components/ui/menubar";
import { Button } from "@repo/ui/components/ui/button";
import { DeviceSelector } from "./device-selector";
import { useEditorCommandsObservers } from "./use-editor-commands-observer";

export const TopBarLeftButtons = (
  props: React.HTMLAttributes<HTMLDivElement>,
) => {
  const editor = useEditor();
  const { UndoManager, Commands } = editor;

  const cmdButtons: CommandButton[] = React.useMemo(
    () => [
      {
        id: "core:undo",
        label: "Undo",
        icon: UndoIcon,
        disabled: () => !UndoManager.hasUndo(),
      },
      {
        id: "core:redo",
        label: "Redo",
        icon: RedoIcon,
        disabled: () => !UndoManager.hasRedo(),
      },
      {
        id: "core:fit-viewport",
        label: "Fit Viewport",
        icon: FullscreenIcon,
      },
      {
        id: "core:component-outline",
        label: "Show Outline",
        icon: SquareRoundCornerIcon,
      },
      {
        id: "designer:set-absolute-mode",
        label: "Absolute Mode",
        icon: MagnetIcon,
      },
    ],
    [UndoManager],
  );

  useEditorCommandsObservers({ cmdButtons });

  return (
    <Menubar className="border-none">
      <MenubarMenu>
        <MenubarTrigger>Properties</MenubarTrigger>
        <MenubarContent>
          <MenubarGroup>
            <MenubarItem>
              Save
              <MenubarShortcut>Ctrl+S</MenubarShortcut>
            </MenubarItem>
            <MenubarItem>
              Save as HTML
              <MenubarShortcut>Ctrl+Shift+S</MenubarShortcut>
            </MenubarItem>
          </MenubarGroup>
          <MenubarSeparator />
          <MenubarGroup>
            <MenubarItem
              disabled={!UndoManager.hasUndo()}
              onClick={() => Commands.run("core:undo")}
            >
              Undo
              <MenubarShortcut>Ctrl+Z</MenubarShortcut>
            </MenubarItem>
            <MenubarItem
              disabled={!UndoManager.hasRedo()}
              onClick={() => Commands.run("core:redo")}
            >
              Redo
              <MenubarShortcut>Ctrl+Shift+Z</MenubarShortcut>
            </MenubarItem>
          </MenubarGroup>
          <MenubarSeparator />
          <MenubarGroup>
            <MenubarSub>
              <MenubarSubTrigger>Viewport</MenubarSubTrigger>
              <MenubarSubContent>
                <DeviceSelector />
              </MenubarSubContent>
            </MenubarSub>

            <MenubarSub>
              <MenubarSubTrigger>Tools</MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarCheckboxItem
                  checked={Commands.isActive("core:component-outline")}
                  onClick={() =>
                    Commands.isActive("core:component-outline")
                      ? Commands.stop("core:component-outline")
                      : Commands.run("core:component-outline")
                  }
                >
                  Outline
                </MenubarCheckboxItem>
                <MenubarCheckboxItem
                  checked={Commands.isActive("designer:set-absolute-mode")}
                  onClick={() =>
                    Commands.isActive("designer:set-absolute-mode")
                      ? Commands.stop("designer:set-absolute-mode")
                      : Commands.run("designer:set-absolute-mode")
                  }
                >
                  Absolute Mode
                </MenubarCheckboxItem>
              </MenubarSubContent>
            </MenubarSub>
          </MenubarGroup>
          <MenubarSeparator />
          <MenubarGroup>
            <MenubarItem>Exit</MenubarItem>
          </MenubarGroup>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
};
