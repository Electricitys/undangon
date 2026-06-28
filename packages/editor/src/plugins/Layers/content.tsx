import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { BlocksProvider, LayersProvider } from "@grapesjs/react";
import LayerManager from "./layer-manager";

export const LayerPluginContent = () => {
  return (
    <ScrollArea className={"grow h-px"}>
      <LayersProvider>{(props) => <LayerManager {...props} />}</LayersProvider>
    </ScrollArea>
  );
};
