import { Plugin } from "@repo/editor";
import { LibraryBigIcon } from "lucide-react";
import { BlockLibrarySidebar } from "./sidebar";
import { SaveBlockDialog } from "./dialogs/save-block-dialog";
import { BuyBlockDialog } from "./dialogs/buy-block-dialog";

/**
 * The marketplace, inside the canvas.
 *
 * Two surfaces, the same split the asset manager uses: a sidebar panel listing
 * every block the caller could insert, and a pair of dialogs mounted over the
 * canvas that handle the two moments the panel cannot — saving a selection as a
 * new block, and paying for a locked one.
 *
 * No `plugin` fn. The one thing that needs the raw editor instance — the
 * "Save as block" toolbar button and its command — lives in `PluginGeneral`, so
 * the gesture exists even in an editor that never mounts this panel.
 *
 * Deliberately **not** part of the block editor's own plugin set: a block does
 * not nest a marketplace block, and offering to sell one designer's work from
 * inside another's would make provenance unanswerable.
 */
export const PluginBlockLibrary: Plugin = {
  name: "block-library",
  label: "Library",
  icon: <LibraryBigIcon />,
  render: () => <BlockLibrarySidebar />,
  renderToCanvas: () => (
    <>
      <SaveBlockDialog />
      <BuyBlockDialog />
    </>
  ),
};
