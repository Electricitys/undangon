import { DevicesProvider } from "@grapesjs/react";
import {
  MenubarCheckboxItem,
  MenubarGroup,
} from "@repo/ui/components/ui/menubar";

export const DeviceSelector = () => {
  return (
    <DevicesProvider>
      {({ selected, select, devices }) => {
        return (
          <MenubarGroup>
            {devices.map((device) => (
              <MenubarCheckboxItem
                key={device.id}
                checked={selected === device.id}
                onClick={() => select(device.id as string)}
              >
                {device.getName()}
              </MenubarCheckboxItem>
            ))}
          </MenubarGroup>
        );
      }}
    </DevicesProvider>
  );
};
