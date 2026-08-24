import { cn } from "@repo/ui/lib/utils";
import { useEditorSidebarContext } from "./provider";
import { FC, PropsWithChildren, useState } from "react";
import { useLocalStorage } from "../../../../hooks/use-local-storage";
import { SidebarResizer } from "../Layout/sidebar-resizer";
import {
  PANEL_WIDTH_DEFAULT,
  PANEL_WIDTH_KEY,
  clampPanelWidth,
} from "../Layout/panel-width";

export const PluginTab: FC<PropsWithChildren> = ({ children }) => {
  return children;
};

/**
 * The left plugin panel: whichever plugin the rail has selected, at a width the
 * designer chooses.
 *
 * ## ⚠️ The width is inline **only while a panel is open**
 *
 * The panel collapses with `data-[selected=false]:w-0`, and an inline
 * `style={{ width }}` beats a class — so applying it unconditionally would leave a
 * resized panel refusing to collapse when the rail is toggled off. Gating it on
 * `selected` lets the class win in the one state where it has to.
 *
 * The stored width goes through `clampPanelWidth` on the way out as well as in:
 * `localStorage` is untrusted, and a `NaN` reaching `style.width` collapses the
 * panel silently.
 */
export default function EditorSidebarContent({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  const { selected, plugins } = useEditorSidebarContext();
  const [storedWidth, setStoredWidth] = useLocalStorage<number>(
    PANEL_WIDTH_KEY,
    PANEL_WIDTH_DEFAULT,
  );
  const [resizing, setResizing] = useState(false);
  const width = clampPanelWidth(storedWidth);

  return (
    <div
      data-selected={selected || false}
      data-resizing={resizing}
      style={selected ? { width } : undefined}
      className={cn(
        "gjs-left-sidebar relative flex flex-col",
        className,
        // Suspended mid-drag, or every pointer move animates towards a width the
        // next move has already replaced and the edge lags the cursor.
        "transition-all data-[resizing=true]:transition-none",
        "data-[selected=false]:w-0",
      )}
    >
      {plugins.map(({ name, render: Render }) => {
        if (selected !== name) return null;

        return (
          <PluginTab key={name}>
            <Render />
          </PluginTab>
        );
      })}

      {selected && (
        <SidebarResizer
          width={width}
          onWidth={setStoredWidth}
          onDraggingChange={setResizing}
          label="Resize the left panel"
        />
      )}
    </div>
  );
}
