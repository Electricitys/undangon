import * as React from "react";
import {
  BlocksProvider,
  LayersProvider,
  PagesProvider,
  SelectorsProvider,
  StylesProvider,
  TraitsProvider,
} from "@grapesjs/react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import {
  BrushIcon,
  CogIcon,
  FilesIcon,
  Grid2X2Icon,
  Layers2Icon,
  Layers3Icon,
  LayersIcon,
} from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import SelectorManager from "./selector-manager";
import StyleManager from "./style-manager";
import BlockManager from "./blocks-manager";
import { Separator } from "@repo/ui/components/ui/separator";
import TraitManager from "./trait-manager";
import LayerManager from "./layer-manager";
import PageManager from "./page-manager";

export default function RightSidebar({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <Tabs defaultValue="styles" className={cn("gjs-right-sidebar", className)}>
      <TabsList className="flex shrink-0 w-full h-11 border-b rounded-none">
        <TabsTrigger value={"styles"} title="Styles">
          <BrushIcon size={1} />
        </TabsTrigger>
        <TabsTrigger value="settings" title="Settings">
          <CogIcon />
        </TabsTrigger>
        <TabsTrigger value="layers" title="Layers">
          <Layers2Icon />
        </TabsTrigger>
        <TabsTrigger value="blocks" title="Blocks">
          <Grid2X2Icon />
        </TabsTrigger>
        <TabsTrigger value="pages" title="Pages">
          <FilesIcon />
        </TabsTrigger>
      </TabsList>
      <ScrollArea className={"flex-grow h-[1px]"}>
        <TabsContent value="styles" forceMount={true}>
          <SelectorsProvider>
            {(props) => <SelectorManager {...props} />}
          </SelectorsProvider>
          <Separator />
          <StylesProvider>
            {(props) => <StyleManager {...props} />}
          </StylesProvider>
        </TabsContent>
        <TabsContent value="settings">
          <TraitsProvider>
            {(props) => <TraitManager {...props} />}
          </TraitsProvider>
        </TabsContent>
        <TabsContent value="layers">
          <LayersProvider>
            {(props) => <LayerManager {...props} />}
          </LayersProvider>
        </TabsContent>
        <TabsContent value="blocks">
          <BlocksProvider>
            {(props) => <BlockManager {...props} />}
          </BlocksProvider>
        </TabsContent>
        <TabsContent value="pages">
          <PagesProvider>{(props) => <PageManager {...props} />}</PagesProvider>
        </TabsContent>
      </ScrollArea>
    </Tabs>
  );
}
