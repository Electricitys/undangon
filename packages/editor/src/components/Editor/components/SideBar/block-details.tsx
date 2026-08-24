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

import { useLocalStorage } from "../../../../hooks/use-local-storage";
import { SidebarResizer } from "../Layout/sidebar-resizer";
import { RIGHT_PANEL, clampWidth } from "../Layout/panel-width";

/**
 * The inspector, at a width the designer chooses.
 *
 * ## Why this had to stop being 280px
 *
 * The width was a hard-coded `max-w-70` at the call site. That was survivable while
 * the panel was a flat list of two-column fields; it is not survivable for the
 * Style panel's **design** arrangement, whose groups pair fields into rows and give
 * segmented controls a full row of their own. `RIGHT_PANEL` keeps 280 as the
 * default, so nothing moves for anyone who never drags it.
 *
 * Unlike the left panel this one never collapses, and both differences follow from
 * that. The inline width is **unconditional** — there is no `w-0` state for a class
 * to have to win, so no `selected` gate. And there is **no width transition**: the
 * left panel animates because it slides open from nothing, whereas here a
 * transition would only make every keyboard step lag the value it already has. No
 * transition also means no `data-resizing` flag, since that existed solely to
 * suspend one mid-drag.
 */
export default function BlockDetailsSidebar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { isComponentSelected } = useEditor();
  /**
   * ## ⚠️ `initializeWithValue: false` is what makes the stored width apply at all
   *
   * With the default (`true`), `useLocalStorage`'s `useState` initializer reads
   * storage during hydration and returns the stored width — so the hook's own
   * mount effect then calls `setStoredValue` with a value **identical** to the one
   * already in state, React bails out of the re-render, and the DOM keeps the
   * *server*-rendered default forever. The state said 420 while the panel sat at
   * 280, which is exactly what an e2e run measured.
   *
   * Opting out makes both server and client start at the default, so the mount
   * effect performs a real state change and React patches the style. The cost is
   * one frame at the default width, which is why this panel has no width
   * transition — the correction lands as a snap rather than a visible slide.
   *
   * The left panel escapes this only by accident: it applies its width solely
   * while a plugin is selected, and selecting one is itself a state change.
   */
  const [storedWidth, setStoredWidth] = useLocalStorage<number>(
    RIGHT_PANEL.key,
    RIGHT_PANEL.default,
    { initializeWithValue: false },
  );
  // Clamped on the way out as well as in: `localStorage` is untrusted, and a `NaN`
  // reaching `style.width` collapses the panel with no error anywhere.
  const width = clampWidth(RIGHT_PANEL, storedWidth);

  return (
    <div
      {...props}
      style={{ width }}
      className={cn(
        "gjs-right-sidebar relative flex flex-col shrink-0",
        className,
      )}
    >
      <SidebarResizer
        width={width}
        onWidth={setStoredWidth}
        spec={RIGHT_PANEL}
        side="right"
        label="Resize the inspector"
      />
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
