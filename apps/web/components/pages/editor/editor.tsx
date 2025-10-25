"use client";

import {
  EditorConfig,
  grapesjs,
  ProjectData,
  usePlugin,
  type Editor as GEditor,
} from "grapesjs";
import gjsPluginBlockBasic from "grapesjs-blocks-basic";
import GJSEditor, { AssetsProvider, Canvas } from "@grapesjs/react";
import { FC } from "react";
import Topbar from "./top-bar";
import RightSidebar from "./right-sidebar";
import AssetManager, { AssetManagerProps } from "./asset-manager";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { GjsPluginBasicBlocks } from "./plugins/basic-blocks";
import LeftSidebar from "./side-bar/left-sidebar";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { EditorSidebar } from "./side-bar/sidebar";
import { LeftSidebarContextProvider } from "./side-bar/left-sidebar-provider";
import {
  CommandEssentialType,
  GjsPluginCommandEssentials,
} from "./plugins/command-essentials";
import { GjsPluginSectionBlock } from "./plugins/section-block/section-block";
import GJSPluginVariableManager from "./plugins/variable-manager/plugin";
import { EditorCanvas } from "./editor-canvas";
import { GjsPluginCanvasFullSize } from "./plugins/canvas-full-size";
import "./editor.css";

type EditorProps = {
  initialData?: ProjectData;
  onSave?: (data: ProjectData, editor: GEditor) => void;
  onSaveAsHTML?: (data: { html: string; css?: string }) => void;
  onExit?: () => void;
  assetManager?: Pick<AssetManagerProps, "onLoaded" | "onUpload" | "onRemove">;
  options?: EditorConfig;
};

const DEFAULT_OPTIONS: EditorConfig = {
  storageManager: false,
  selectorManager: { componentFirst: false },
  assetManager: {
    custom: {
      open: () => {},
      close: () => {},
    },
  },
  undoManager: {
    trackSelection: false,
  },
  parser: {
    optionsHtml: {
      allowScripts: true,
    },
  },
  canvas: {
    styles: ["/editor-style.css"],
    scripts: ["https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"],
  },
  deviceManager: {
    default: "mobilePortrait",
    devices: [
      {
        id: "desktop",
        name: "Desktop",
        width: "",
      },
      {
        id: "tablet",
        name: "Tablet",
        width: "770px",
        widthMedia: "992px",
      },
      {
        name: "Mobile landscape",
        width: "568px",
        height: "360px",
        widthMedia: "768px",
        priority: 768,
        id: "mobileLandscape",
      },
      {
        name: "Mobile portrait",
        width: "320px",
        height: "480px",
        widthMedia: "480px",
        priority: 480,
        id: "mobilePortrait",
      },
    ],
  },
};

export const Editor: FC<EditorProps> = ({
  initialData,
  onSave,
  onSaveAsHTML,
  onExit,
  options,
  assetManager,
}) => {
  const defaultData = initialData || {
    pages: [
      {
        name: "Home page",
        component: `<section class="p-2"><h1>Start to styling, double click me to edit</h1></section>`,
      },
    ],
  };

  const commands: CommandEssentialType[] = [
    {
      command: "core:save-project",
      handler: {
        run: (editor) => {
          console.log("Save", editor.getProjectData());
          if (onSave) onSave(editor.getProjectData(), editor);
        },
      },
    },
    {
      command: "core:exit-project",
      handler: {
        run: (editor) => {
          if (onSave) onSave(editor.getProjectData(), editor);
        },
      },
    },
    {
      command: "core:save-project-as-html",
      handler: {
        run: (editor) => {
          if (onSaveAsHTML)
            onSaveAsHTML({ html: editor.getHtml(), css: editor.getCss() });
        },
      },
    },
  ];

  return (
    <GJSEditor
      grapesjs={grapesjs}
      grapesjsCss="/grapes.min.css"
      options={{
        ...DEFAULT_OPTIONS,
        ...options,
        projectData: defaultData,
      }}
      plugins={[
        usePlugin(GjsPluginCanvasFullSize, {}),
        usePlugin(gjsPluginBlockBasic, {}),
        usePlugin(GjsPluginBasicBlocks, {}),
        // usePlugin(GjsPluginDynamicDataBlock, {}),
        usePlugin(GjsPluginCommandEssentials, {
          commands: commands,
        }),
        usePlugin(GjsPluginSectionBlock, {}),
        usePlugin(GJSPluginVariableManager, {}),
      ]}
      // onEditor={handleEditor}
    >
      <SidebarProvider open={false}>
        <LeftSidebarContextProvider>
          <EditorSidebar />
          <SidebarInset>
            <div className="flex h-full">
              <LeftSidebar className={"gjs-column-r w-[300px] border-r"} />

              <div className="gjs-column-m flex flex-col flex-grow w-[1px]">
                <Topbar className="border-b" />
                <EditorCanvas />
              </div>

              <RightSidebar className={"gjs-column-r w-[300px] border-l"} />
            </div>
          </SidebarInset>
        </LeftSidebarContextProvider>
      </SidebarProvider>

      {assetManager && (
        <AssetsProvider>
          {({ assets, select, close, open }) => (
            <Dialog
              open={open}
              onOpenChange={(open) => {
                !open && close();
              }}
            >
              <DialogContent
                className="w-full flex flex-col"
                style={{
                  maxWidth: "768px",
                  height: "95vh",
                }}
              >
                <DialogHeader>
                  <DialogTitle>Select image</DialogTitle>
                </DialogHeader>
                <AssetManager
                  {...assetManager}
                  assets={assets}
                  select={select}
                  close={close}
                />
              </DialogContent>
            </Dialog>
          )}
        </AssetsProvider>
      )}
    </GJSEditor>
  );
};
