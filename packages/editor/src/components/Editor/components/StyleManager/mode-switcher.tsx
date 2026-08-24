import { FC } from "react";
import { LayoutPanelTopIcon, CodeIcon } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";

import { PanelMode, coercePanelMode } from "./panel-mode";

/**
 * Which arrangement the Style panel shows.
 *
 * Segmented control, matching the house pattern `plugins/ContentFields/content.tsx`
 * names: a `Tabs` with a full-width `TabsList` and **no `TabsContent`**, driven by
 * external state. The panel below is not tab content — it is the same panel
 * arranged differently — so rendering it inside a `TabsContent` would tie its
 * mounting to the tab and throw away every field's draft state on a mode switch.
 *
 * `coercePanelMode` on the way out as well as in: `onValueChange` hands back a
 * bare string, and this is the boundary where it becomes a `PanelMode`.
 */
export const StylePanelModeSwitcher: FC<{
  mode: PanelMode;
  onMode: (mode: PanelMode) => void;
}> = ({ mode, onMode }) => (
  <div className="px-2 pb-2">
    <Tabs value={mode} onValueChange={(next) => onMode(coercePanelMode(next))}>
      <TabsList className="w-full">
        <TabsTrigger value="design" className="gap-1.5">
          <LayoutPanelTopIcon className="size-3.5" />
          Design
        </TabsTrigger>
        {/*
          "CSS", not "Advanced": it says what the list is rather than implying the
          other mode is for beginners. This is the sector list, unchanged.
        */}
        <TabsTrigger value="css" className="gap-1.5">
          <CodeIcon className="size-3.5" />
          CSS
        </TabsTrigger>
      </TabsList>
    </Tabs>
  </div>
);
