import * as React from "react";
import { DevicesProvider, WithEditor } from "@grapesjs/react";
import TopbarButtons from "./top-bar-buttons";
import { cn } from "@repo/ui/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { TopMenuBar } from "./top-menu-bar";
import { AppIcon } from "./app-icon";

export default function Topbar({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <WithEditor>
      <div
        className={cn("gjs-top-sidebar flex items-center p-1 h-11", className)}
      >
        <AppIcon className="mr-2" />
        <TopMenuBar />
        <DevicesProvider>
          {({ selected, select, devices }) => {
            return (
              <Select value={selected} onValueChange={(value) => select(value)}>
                <SelectTrigger className="ml-auto">
                  <SelectValue placeholder="Device" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((device) => (
                    <SelectItem value={String(device.id)} key={device.id}>
                      {device.getName()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          }}
        </DevicesProvider>
        <TopbarButtons className=" px-2" />
      </div>
    </WithEditor>
  );
}
