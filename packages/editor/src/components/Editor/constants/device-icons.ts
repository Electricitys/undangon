import {
  LaptopIcon,
  LucideIcon,
  MoveHorizontalIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";

/**
 * The glyph for each viewport in `EDITOR_DEVICES`.
 *
 * Shared rather than local to the switcher because the Style Manager's
 * breakpoint indicator names the same viewports in its popover, and a designer
 * reading "the phone one" in two panels has to be shown the same phone. A device
 * with no entry here renders by name instead — adding a viewport must not be
 * able to crash the top bar.
 */
export const DEVICE_ICONS: Record<string, LucideIcon> = {
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
  laptop: LaptopIcon,
  responsive: MoveHorizontalIcon,
};
