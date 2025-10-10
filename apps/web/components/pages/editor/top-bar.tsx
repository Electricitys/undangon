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
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@repo/ui/components/ui/menubar";

const topbar_options = [
  {
    name: "File",
    contents: [
      {
        name: "New Page",
      },
      { type: "separator" },
      {
        name: "Save",
      },
      {
        name: "Save as ...",
      },
    ],
  },
  {
    name: "Edit",
    contents: [
      {
        name: "New Page",
      },
      { type: "separator" },
      {
        name: "Save",
      },
      {
        name: "Save as ...",
      },
    ],
  },
  {
    name: "Select",
    contents: [
      {
        name: "New Page",
      },
      { type: "separator" },
      {
        name: "Save",
      },
      {
        name: "Save as ...",
      },
    ],
  },
];

export default function Topbar({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("gjs-top-sidebar flex items-center p-1 h-11", className)}
    >
      <Menubar>
        {topbar_options.map((item, idx) => (
          <MenubarMenu key={item.name}>
            <MenubarTrigger>{item.name}</MenubarTrigger>
            <MenubarContent>
              {item.contents.map((i, idx) => {
                if (i.type === "separator")
                  return <MenubarSeparator key={idx} />;
                return <MenubarItem key={idx}>{i.name}</MenubarItem>;
              })}
            </MenubarContent>
          </MenubarMenu>
        ))}
      </Menubar>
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
      <WithEditor>
        <TopbarButtons className=" px-2" />
      </WithEditor>
    </div>
  );
}
