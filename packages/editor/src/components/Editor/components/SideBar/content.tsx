import { cn } from "@repo/ui/lib/utils";
import { useEditorSidebarContext } from "./provider";
import { FC, PropsWithChildren } from "react";

export const PluginTab: FC<PropsWithChildren> = ({ children }) => {
  return children;
};

export default function EditorSidebarContent({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  const { selected, plugins } = useEditorSidebarContext();

  return (
    <div
      data-selected={selected || false}
      className={cn(
        "gjs-left-sidebar flex flex-col",
        className,
        "transition-all",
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
    </div>
  );
}
