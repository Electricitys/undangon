import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { DataSourceManager } from "./data-source-manager";

export const DataSourcePluginContent = () => {
  return (
    <ScrollArea className={"grow h-px"}>
      <DataSourceManager />
    </ScrollArea>
  );
};
