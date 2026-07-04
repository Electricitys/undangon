import * as React from "react";
import {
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
import { BrushIcon, CogIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import SelectorManager from "../SelectorManager";
import StyleManager from "../StyleManager";
import { Separator } from "@repo/ui/components/ui/separator";
import TraitManager from "../TraitManager";

export default function BlockDetailsSidebar({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("gjs-right-sidebar flex flex-col", className)}>
      <ScrollArea className={"grow h-px"}>
        <SelectorsProvider>
          {(props) => <SelectorManager {...props} />}
        </SelectorsProvider>
        <Separator />
        <TraitsProvider>
          {(props) => <TraitManager {...props} />}
        </TraitsProvider>
        <Separator />
        <StylesProvider>
          {(props) => <StyleManager {...props} />}
        </StylesProvider>
      </ScrollArea>
    </div>
  );
}
