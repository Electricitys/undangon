import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { FC, PropsWithChildren, useMemo } from "react";
import { Canvas } from "../Canvas";
import { EditorSidebarContextProvider } from "../SideBar/provider";
import { EditorSidebar } from "../SideBar";
import EditorSidebarContent from "../SideBar/content";
import BlockDetailsSidebar from "../SideBar/block-details";
import { EditorTopBar } from "../TopBar";
import { EditorOverlayTarget } from "./editor-overlay-portal";
import { useEditor } from "../../provider";

export const Layout: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditor();

  const PluginRendererToCanvas = useMemo(() => {
    console.log("RERENDER");
    return () => {
      return editor.plugins.map(({ name, renderToCanvas: RenderToCanvas }) => {
        if (!RenderToCanvas) return null;
        return <RenderToCanvas key={name} />;
      });
    };
  }, [editor]);

  console.log("PluginRendererToCanvas", PluginRendererToCanvas);

  return (
    <div className="undangon">
      <SidebarProvider open={false}>
        <EditorSidebarContextProvider>
          <PluginRendererToCanvas />
          <EditorSidebar />
          <SidebarInset>
            <EditorTopBar />
            <div className="flex h-full">
              <EditorSidebarContent
                className={
                  "gjs-column-r w-75 border-r data-[selected=false]:border-0"
                }
              />
              <div
                id={"editor-canvas"}
                className="relative flex h-full grow w-px"
              >
                <div className="gjs-column-m flex flex-col grow w-px">
                  <Canvas />
                </div>
                <BlockDetailsSidebar
                  className={"gjs-column-r max-w-70 w-full border-l"}
                />
                <EditorOverlayTarget className="absolute z-50 inset-0 pointer-events-none" />
              </div>
            </div>
          </SidebarInset>
        </EditorSidebarContextProvider>
      </SidebarProvider>
    </div>
  );
};
