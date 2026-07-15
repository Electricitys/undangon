import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { FC, PropsWithChildren } from "react";
import { Canvas } from "../Canvas";
import { EditorSidebarContextProvider } from "../SideBar/provider";
import { EditorSidebar } from "../SideBar";
import EditorSidebarContent from "../SideBar/content";
import BlockDetailsSidebar from "../SideBar/block-details";
import { EditorTopBar } from "../TopBar";
import { Editor } from "../..";
import { EditorOverlayTarget } from "./editor-overlay-portal";

export const Layout: FC<PropsWithChildren> = ({ children }) => {
  return (
    <div className="undangon">
      <SidebarProvider open={false}>
        <EditorSidebarContextProvider>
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
                  className={"gjs-column-r max-w-67 border-l"}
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
