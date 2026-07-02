import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { FC, PropsWithChildren } from "react";
import { Canvas } from "../Canvas";
import { EditorSidebarContextProvider } from "../SideBar/provider";
import { EditorSidebar } from "../SideBar";
import EditorSidebarContent from "../SideBar/content";
import BlockDetailsSidebar from "../SideBar/block-details";
import { EditorTopBar } from "../TopBar";

export const Layout: FC<PropsWithChildren> = ({ children }) => {
  return (
    <div className="undangon">
      <SidebarProvider open={false}>
        <EditorSidebarContextProvider defaultValue="blocks">
          <EditorSidebar />
          <SidebarInset>
            <EditorTopBar />
            <div className="flex h-full">
              <EditorSidebarContent
                className={
                  "gjs-column-r w-75 border-r data-[selected=false]:border-0"
                }
              />
              <div className="gjs-column-m flex flex-col grow w-px">
                <Canvas />
              </div>
              <BlockDetailsSidebar className={"gjs-column-r w-75 border-l"} />
            </div>
          </SidebarInset>
        </EditorSidebarContextProvider>
      </SidebarProvider>
    </div>
  );
};
