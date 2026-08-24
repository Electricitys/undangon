import { SidebarInset, SidebarProvider } from "@repo/ui/components/ui/sidebar";
import { FC, PropsWithChildren, useMemo } from "react";
import { Canvas } from "../Canvas";
import { CanvasIndicator } from "../Canvas/canvas-indicator";
import { EditorSidebarContextProvider } from "../SideBar/provider";
import { EditorSidebar } from "../SideBar";
import EditorSidebarContent from "../SideBar/content";
import BlockDetailsSidebar from "../SideBar/block-details";
import { EditorTopBar } from "../TopBar";
import { EditorOverlayTarget } from "./editor-overlay-portal";
import { useEditor, WithEditor } from "../../provider";

export const Layout: FC<PropsWithChildren> = () => {
  const editor = useEditor();

  const PluginRendererToCanvas = useMemo(() => {
    return () => {
      return editor.plugins.map(({ name, renderToCanvas: RenderToCanvas }) => {
        if (!RenderToCanvas) return null;
        return <RenderToCanvas key={name} />;
      });
    };
  }, [editor]);

  return (
    <div className="undangon">
      <SidebarProvider open={false}>
        <EditorSidebarContextProvider>
          {/*
           * Guarded, because `renderToCanvas` runs on the first render — before
           * GrapesJS has initialised and therefore before there is an editor
           * instance at all.
           *
           * A plugin rendering to the canvas is, by definition, about the
           * canvas, so most of these components reach for `useEditor()` from
           * `@grapesjs/react` — which *throws* when the instance is missing
           * rather than returning null. One plugin doing that (`block-library`
           * mounts `SaveBlockDialog` here) took down the entire editor with
           * "useEditor used before the load of the editor instance", on every
           * route that mounts it.
           *
           * `WithEditor` renders nothing until the instance exists, which is the
           * fix the error message itself asks for. Guarding here rather than in
           * each dialog is deliberate: it makes the contract true for every
           * plugin, instead of leaving the same trap armed for the next one.
           */}
          <WithEditor>
            <PluginRendererToCanvas />
          </WithEditor>
          <EditorSidebar />
          <SidebarInset>
            <EditorTopBar />
            <div className="flex h-full">
              {/* No width here any more — the panel owns it, because the width is
                  drag-resizable and persisted and has to be suppressed while the
                  panel is collapsed. See `SideBar/content.tsx`. */}
              <EditorSidebarContent
                className={
                  "gjs-column-r shrink-0 border-r data-[selected=false]:border-0"
                }
              />
              <div
                id={"editor-canvas"}
                className="relative flex h-full grow w-px"
              >
                <div className="gjs-column-m flex flex-col grow w-px">
                  {/*
                    Above the frame, never over it — see the docblock in
                    `canvas-indicator.tsx` for why a docked slot is the one shape
                    of canvas chrome that needs no rect measurement.
                  */}
                  <CanvasIndicator />
                  <Canvas />
                </div>
                {/* No width here any more — the panel owns it, for the same
                    reason the left one does: it is drag-resizable and persisted.
                    See `SideBar/block-details.tsx`. */}
                <BlockDetailsSidebar className={"gjs-column-r border-l"} />
                <EditorOverlayTarget className="absolute z-50 inset-0 pointer-events-none" />
              </div>
            </div>
          </SidebarInset>
        </EditorSidebarContextProvider>
      </SidebarProvider>
    </div>
  );
};
