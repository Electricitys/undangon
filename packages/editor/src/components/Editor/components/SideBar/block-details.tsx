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
import {
  BrushIcon,
  CogIcon,
  MousePointerClickIcon,
  MousePointerIcon,
} from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import SelectorManager from "../SelectorManager";
import StyleManager from "../StyleManager";
import { Separator } from "@repo/ui/components/ui/separator";
import TraitManager from "../TraitManager";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { useState } from "react";
import { useEditor } from "../../provider";

export default function BlockDetailsSidebar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { isComponentSelected } = useEditor();

  return (
    <div
      {...props}
      className={cn("gjs-right-sidebar flex flex-col", className)}
    >
      <ScrollArea className={"grow h-px"}>
        {!isComponentSelected && (
          <Empty>
            <EmptyHeader>
              <div className="border border-dashed border-primary p-4">
                <MousePointerClickIcon
                  strokeWidth={1}
                  absoluteStrokeWidth={true}
                  className="size-10"
                />
              </div>
            </EmptyHeader>
            <EmptyContent>
              <EmptyDescription>
                Select element to view properties
              </EmptyDescription>
            </EmptyContent>
          </Empty>
        )}
        {isComponentSelected && (
          <>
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
          </>
        )}
      </ScrollArea>
    </div>
  );
}
