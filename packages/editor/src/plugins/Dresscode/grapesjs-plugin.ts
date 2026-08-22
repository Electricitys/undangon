import type { Editor } from "grapesjs";
import { BLOCK_CATEGORY_SECTIONS } from "../../blocks/categories";
import { dresscodeRepeatDefinition } from "../ContentFields/repeat-blocks";
import { DRESSCODE_FIELD, ensureDresscodeField } from "./dresscode-field";
import { dresscodeSection } from "./definitions";

export const DRESSCODE_BLOCK_ID = "srg-dresscode-1";

/**
 * *Dresscode* — a palette of colours the couple asks guests to wear.
 *
 * ## Registers a Blocks entry and nothing else
 *
 * No component type, no script, no traits. A swatch is a plain `<div>` whose
 * `background-color` is bound to the row through the generic bound-style channel
 * (`render/bound-styles.ts`), so the whole section is core types and the published
 * page carries the colours with no JavaScript and no plugin ([ADR 0038]).
 *
 * That is why `environments` is `["editor"]`: the Blocks entry and the
 * `block:drag:stop` listener are BlockManager surfaces the render path never reaches.
 */
export const GjsPluginDresscodeBlock = (editor: Editor): void => {

  editor.BlockManager.add(DRESSCODE_BLOCK_ID, {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Dresscode",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a4 4 0 0 0-4 4v1H6.5A2.5 2.5 0 0 0 4 10.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.5A2.5 2.5 0 0 0 17.5 8H16V7a4 4 0 0 0-4-4Zm0 2a2 2 0 0 1 2 2v1h-4V7a2 2 0 0 1 2-2Zm-3.5 6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm7 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/></svg>`,
    // The collection over the `dresscode` field, in the section's row slot. The
    // field itself is declared on drop, below.
    content: dresscodeSection([
      dresscodeRepeatDefinition(DRESSCODE_FIELD),
    ]) as never,
  });

  /**
   * Declare the field the block binds to, on drop.
   *
   * `block:drag:stop` is a BlockManager event, so it fires only in the editor — and
   * the id check makes dropping any other block a no-op.
   */
  editor.on("block:drag:stop", (_component, block) => {
    if (block?.getId?.() !== DRESSCODE_BLOCK_ID) return;
    ensureDresscodeField(editor);
  });
};
