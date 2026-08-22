import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { LayersProvider } from "@grapesjs/react";
import LayerManager from "./layer-manager";

/**
 * The Layers tree, in the only panel in the editor that scrolls **sideways**.
 *
 * A row's indent is `level * 10px` with no cap, so a deep tree is genuinely wider
 * than the panel and the choice is to clip it or to scroll to it. Radix gives the
 * scroll viewport an inner wrapper with `display: table`, which sizes to
 * *max-content* — the exact behaviour `SideBar/block-details.tsx` suppresses with
 * `!block` + `min-w-0` because the right panel must never grow. Here it is what we
 * want, so it is left alone and the horizontal scrollbar turns "clips it" into
 * "scrolls to it".
 *
 * ⚠️ **The scrolling has to happen here, at the viewport — not on the tree div
 * inside.** The drag indicator is `absolute w-full` within that tree div, so if the
 * div became the scroller the indicator would be only as wide as the visible panel
 * and would slide out from under the rows. Scrolling the viewport translates the
 * whole tree together. `layer-manager/index.tsx` therefore owns no overflow at all.
 */
export const LayerPluginContent = () => {
  return (
    <ScrollArea className={"grow h-px"} orientation="both">
      <LayersProvider>{(props) => <LayerManager {...props} />}</LayersProvider>
    </ScrollArea>
  );
};
