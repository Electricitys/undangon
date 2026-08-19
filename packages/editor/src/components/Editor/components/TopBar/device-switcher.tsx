import {
  ToggleGroup,
  ToggleGroupItem,
} from "@repo/ui/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  LaptopIcon,
  LucideIcon,
  MoveHorizontalIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import { useEditor as useEditorInstance } from "@grapesjs/react";
import { useSelectedDevice } from "@repo/editor/hooks/use-selected-device";
import { EDITOR_DEVICES } from "../../constants/devices";

const ICONS: Record<string, LucideIcon> = {
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
  laptop: LaptopIcon,
  responsive: MoveHorizontalIcon,
};

/**
 * The canvas viewport switcher.
 *
 * The device list has been configured since the editor was built and nothing
 * ever called `setDevice`, so the canvas was permanently pinned to a phone and
 * the other viewports were unreachable. `plugins/CanvasViewport` has been
 * listening for `device:select` the whole time; this is the thing that fires it.
 *
 * Derived from `EDITOR_DEVICES` rather than hard-coded, so adding a viewport is
 * one edit in one file. A device with no icon still renders — labelled, without
 * a glyph — rather than crashing the top bar.
 *
 * `type="single"` so it reads as one viewport at a time, which is what it is.
 * Radix hands back `""` when the active item is clicked again; ignoring that is
 * deliberate — deselecting a viewport is not a state the canvas has.
 *
 * ## The selected state is styled off `aria-checked`, not `data-state`
 *
 * `ToggleGroupItem` normally paints itself with `data-[state=on]`, but each item
 * here is also a `TooltipTrigger asChild` — so the two primitives collapse onto
 * one `<button>` and the tooltip's `data-state="closed"` lands last and wins.
 * The result is a switcher that changes the canvas and never shows which
 * viewport you are on. `aria-checked` is set by the toggle alone, and it is the
 * attribute a screen reader is already reading, so styling from it keeps the
 * visual and the announced state provably the same thing.
 *
 * `tabIndex` is set here for the same collision: the roving-focus tab stop is
 * lost in the collapse, leaving every item at `-1` and the whole group
 * unreachable by keyboard. One stop on the selected viewport restores the
 * pattern a segmented control is supposed to have — Tab to enter, arrows to move
 * within — because Radix still handles the arrow keys itself.
 */
export const DeviceSwitcher = () => {
  const editor = useEditorInstance();
  const selected = useSelectedDevice();

  return (
    <ToggleGroup
      type="single"
      size="sm"
      variant="outline"
      value={selected}
      onValueChange={(id) => id && editor.setDevice(id)}
      aria-label="Canvas viewport"
    >
      {EDITOR_DEVICES.map((device) => {
        const id = String(device.id);
        const Icon = ICONS[id];
        return (
          <Tooltip key={id}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={id}
                aria-label={device.name}
                tabIndex={id === selected ? 0 : -1}
                className="aria-checked:bg-accent aria-checked:text-accent-foreground"
              >
                {Icon ? <Icon /> : device.name}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent>
              {device.name}
              {device.widthMedia ? ` · ≥ ${device.widthMedia}` : ""}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </ToggleGroup>
  );
};
