import * as React from "react";
import { WithEditor } from "@grapesjs/react";
import TopbarButtons from "./top-bar-buttons";
import { cn } from "@repo/ui/lib/utils";

export default function Topbar({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("gjs-top-sidebar flex items-center p-1 h-11", className)}
    >
      <WithEditor>
        <div className="grow"></div>
        {/* <TopMenuBar /> */}
        {/* <DeviceSelector /> */}
        <TopbarButtons className=" px-2" />
      </WithEditor>
    </div>
  );
}
