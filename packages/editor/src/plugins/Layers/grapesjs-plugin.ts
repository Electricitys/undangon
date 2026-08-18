import type { Component, Plugin } from "grapesjs";

import { resetDrill, revealAncestors, undrillOutside } from "./drill";

/**
 * The editor-side half of the Layers panel: everything that has to react to the
 * canvas rather than to a click on a row.
 *
 * Registered as `PluginLayers.plugin`, with no `environments`, so it defaults to
 * editor-only and never runs in the headless renderer — it has nothing to say
 * about a published page.
 */
export const GjsLayersPlugin: Plugin = (editor) => {
  /**
   * Selection drives *reveal*, never *drill*.
   *
   * Reveal, so that clicking a line of text inside the Cover block expands the
   * tree to it — GrapesJS already opens the whole parent chain on canvas
   * selection, and until now the block row was being opened while rendering no
   * children.
   *
   * Never drill, because this handler fires for a customer's ordinary click. The
   * one gesture that grants re-ordering has to be one nobody performs by accident.
   */
  editor.on("component:selected", (component: Component) => {
    revealAncestors(editor, component);
    // …and the corollary: a drill ends when the selection leaves its block.
    undrillOutside(editor, component);
  });

  /**
   * Deliberately not bound to `component:deselected`. GrapesJS emits it for the
   * *outgoing* component immediately before selecting the incoming one, so
   * ending drills there would end them on the very click that selects a child
   * inside the drilled block. `component:selected` alone is enough: it is the
   * only event that knows where the user actually went.
   */

  // Ids are only unique within a document.
  editor.on("load", () => resetDrill(editor));
};
