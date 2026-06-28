import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { BlocksProvider } from "@grapesjs/react";
import BlockManager from "./blocks-manager";

export const BlockPluginContent = () => {
  return (
    <ScrollArea className={"grow h-px"}>
      <BlocksProvider>{(props) => <BlockManager {...props} />}</BlocksProvider>
    </ScrollArea>
  );
};
