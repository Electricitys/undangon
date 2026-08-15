import {
  SelectorsProvider,
  StylesProvider,
  TraitsProvider,
} from "@grapesjs/react";
import { MousePointerClickIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import AnimationManager from "../AnimationManager";
import SelectorManager from "../SelectorManager";
import StyleManager from "../StyleManager";
import { Separator } from "@repo/ui/components/ui/separator";
import TraitManager from "../TraitManager";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
} from "@repo/ui/components/ui/empty";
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
      {/*
        Radix gives the scroll viewport an inner wrapper with `display: table`,
        which sizes to **max-content** — so one child that will not shrink makes
        the whole panel wider than its 280px viewport, and the viewport's
        `overflow-x: hidden` then clips it instead of scrolling to it. Anything
        past the right edge becomes unreachable, which is how a slot's remove
        button ended up at x=1085 in a 985px window.

        Forcing the wrapper back to `block` constrains children to the viewport
        width. Applied here rather than in `@repo/ui`, because the table box is
        exactly what a deliberately horizontal ScrollArea elsewhere relies on.
      */}
      <ScrollArea
        className={
          "grow h-px [&>[data-slot=scroll-area-viewport]>div]:!block " +
          "[&>[data-slot=scroll-area-viewport]>div]:min-w-0"
        }
      >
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
            {/* Reads the selection itself rather than through a provider —
                animation is component attributes, not a GrapesJS manager. */}
            <AnimationManager />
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
