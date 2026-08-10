import type { Component, Plugin } from "grapesjs";

/** Opens the "save this selection as a block" flow. */
export const SAVE_AS_BLOCK_COMMAND = "core:save-as-block";

/**
 * Fired with `{ component }` when the command runs.
 *
 * The command deliberately does **not** save anything. Saving a block needs a
 * title, a role and a network call, none of which belong to `packages/editor` —
 * so this package owns the gesture (a toolbar button on every component) and the
 * app owns the dialog, exactly the way the asset manager is split. If no listener
 * is mounted the button is simply inert rather than broken.
 */
export const BLOCK_SAVE_REQUEST_EVENT = "block:save-request";

/** Inline SVG, because a GrapesJS toolbar item's `label` is an HTML string. */
const SAVE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/></svg>`;

type ToolbarItem = { command?: unknown; label?: string; attributes?: Record<string, unknown> };

export const GjsGeneralPlugin: Plugin = (editor) => {
  // Note: `core:preview` is owned by the editor provider (wires `onPreview`);
  // do not re-register it here or it will silently shadow that handler.

  editor.Commands.add(SAVE_AS_BLOCK_COMMAND, {
    run(em, _sender, options?: { component?: Component }) {
      const component = options?.component ?? em.getSelected();
      if (component) em.trigger(BLOCK_SAVE_REQUEST_EVENT, { component });
      em.Commands.stop(SAVE_AS_BLOCK_COMMAND);
    },
    stop() {},
  });

  /**
   * Add the button to whatever the designer has selected.
   *
   * Done on selection rather than on component type registration because the
   * toolbar is per-instance and every type builds its own default — appending
   * here reaches components this package has never heard of, which is the whole
   * marketplace's worth of them.
   */
  editor.on("component:selected", (component: Component) => {
    // The page wrapper is not a section; "save the entire page as a block" is
    // what a template already is.
    if (component.get("type") === "wrapper" || !component.parent()) return;

    const toolbar = (component.get("toolbar") ?? []) as ToolbarItem[];
    if (toolbar.some((item) => item.command === SAVE_AS_BLOCK_COMMAND)) return;

    // `set` is typed for known component properties only; `toolbar` is one of
    // GrapesJS's own but is not in the public `ComponentProperties` map.
    component.set(
      "toolbar" as never,
      [
        ...toolbar,
        {
          command: SAVE_AS_BLOCK_COMMAND,
          label: SAVE_ICON,
          attributes: { title: "Save as block" },
        },
      ] as never,
    );
  });
};
