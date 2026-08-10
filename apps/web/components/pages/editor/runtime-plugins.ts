import type { Plugin } from "@repo/editor/types/plugin";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";
import { PluginCoverBlock } from "@/components/pages/editor/plugins/cover-block";
import { PluginRsvpBlock } from "@/components/pages/editor/plugins/rsvp-block";
import { PluginWishesBlock } from "@/components/pages/editor/plugins/wishes-block";
import { PluginGiftBlock } from "@/components/pages/editor/plugins/gift-block";

/**
 * Styling/runtime plugins that also run headlessly in preview/production. Kept
 * in a server-safe module (no React hooks / client editor UI) so the public
 * render path can import it without dragging the interactive editor into a
 * server component. The client `UNDANGON_EDITOR_PLUGINS` spreads this in, so
 * "what runs at render time" is declared exactly once.
 */
export const UNDANGON_RUNTIME_PLUGINS: Plugin[] = [
  PluginFontPicker, // environments: editor, preview, production
  PluginCoverBlock, // environments: editor, preview, production
  PluginRsvpBlock, // environments: editor, preview, production
  PluginWishesBlock, // environments: editor, preview, production
  PluginGiftBlock, // environments: editor, preview, production
];
