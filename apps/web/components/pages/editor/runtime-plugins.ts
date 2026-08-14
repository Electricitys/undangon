import type { Plugin } from "@repo/editor/types/plugin";
// The specific module, never `@repo/editor/plugins` — that barrel re-exports the
// interactive panels, and this file is imported by the public render path. Doing
// it the barrel way breaks the build with "createContext in a Server Component".
import { PluginVideoEmbed } from "@repo/editor/plugins/VideoEmbed";
import { PluginColumns } from "@repo/editor/plugins/Columns";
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
  // The layout primitive, not a feature block — but it must run at render time all
  // the same: its `init` reconciles cells against the `columns` prop, so a project
  // holding `{ type: "srg-comp-columns-1", columns: 3 }` would publish two cells
  // without it.
  PluginColumns, // environments: editor, preview, production
  PluginCoverBlock, // environments: editor, preview, production
  PluginRsvpBlock, // environments: editor, preview, production
  PluginWishesBlock, // environments: editor, preview, production
  PluginGiftBlock, // environments: editor, preview, production
  // Not an Undangon feature block — it repairs GrapesJS's own `video` component,
  // which resolves its embed URL in the view layer and therefore serializes
  // without a `src`. Must run at render time or every embedded video publishes as
  // an empty iframe.
  PluginVideoEmbed, // environments: editor, preview, production
];
