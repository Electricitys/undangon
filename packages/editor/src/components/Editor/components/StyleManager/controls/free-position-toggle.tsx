import { FC, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import { Switch } from "@repo/ui/components/ui/switch";

import {
  FREE_POSITION_ELEMENT_COMMAND,
  canFreePositionNow,
} from "../../../../../plugins/FreePosition/free-position-gate";
import {
  FREE_POSITIONS,
  freePositionOffStyleFor,
} from "../../../../../plugins/FreePosition/free-position";

/**
 * The *Free position* switch — the one question the `position` property answers
 * for a designer, asked as a question ([ADR 0045]).
 *
 * Replaces the four-value radio in the Design arrangement. Figma's model: free
 * position is a state you are in or not, not a CSS keyword you pick — `relative`
 * and `fixed` remain reachable in the CSS tab, where the property is still
 * declared for whoever thinks in those terms.
 *
 * ## What each direction writes
 *
 * **On** runs `FREE_POSITION_ELEMENT_COMMAND` — the same measured conversion the
 * canvas drag and the menu action run: the element keeps its exact place, seeded as
 * percentages, the parent becomes a frame, one undo entry. **Off** is one
 * `addStyle` of `freePositionOffStyleFor()`: an explicit `position: static` (a
 * cleared declaration cannot beat a Tailwind class, which would leave the switch
 * visibly stuck ON), the insets and axis margins cleared, the width and the parent
 * frame deliberately untouched.
 *
 * ## Gates
 *
 * Renders nothing when `FREE_POSITION_ELEMENT_COMMAND` is not registered — the
 * same plugin-set gate the action bar uses, so the invitation editor never shows a
 * control that could not work. Reads the current state off **computed** `position`
 * (the pad's reasoning: in this codebase `position` usually arrives from a class,
 * not the `#id` rule). Disabled, with the reason as `title`, when the element
 * cannot be freed — in a repeat, locked, the fluid viewport.
 */
export const FreePositionToggle: FC = () => {
  const editor = useEditor();
  const [, bump] = useState(0);

  /**
   * The pad's subscription, verbatim — `component:styleUpdate`, never
   * `component:update:style`, because with `avoidInlineStyle` on a style edit
   * never touches the component's `style` prop.
   */
  useEffect(() => {
    const refresh = () => bump((n) => n + 1);
    const events =
      "component:selected component:deselected component:styleUpdate device:select undo redo";
    editor.on(events, refresh);
    return () => {
      editor.off(events, refresh);
    };
  }, [editor]);

  if (!editor.Commands.has(FREE_POSITION_ELEMENT_COMMAND)) return null;

  const selected = editor.getSelected();
  const el = selected?.getEl?.() as HTMLElement | undefined;
  if (!selected || !el || el.nodeType !== 1) return null;

  const view = el.ownerDocument?.defaultView;
  if (!view) return null;

  const checked = FREE_POSITIONS.has(view.getComputedStyle(el).position);
  const canFree = checked || canFreePositionNow(editor, selected);

  const toggle = (next: boolean) => {
    const component = editor.getSelected() as Component | undefined;
    if (!component) return;

    if (next) {
      // The measured conversion: keeps its place, frames the parent, one entry.
      editor.runCommand(FREE_POSITION_ELEMENT_COMMAND, { component });
      return;
    }

    const style = freePositionOffStyleFor();
    component.addStyle(style);
    // Debounced fields re-read on this; `addStyle` alone does not notify them.
    editor.trigger("component:styleUpdate", component, { style });
  };

  return (
    <div
      data-free-position-toggle=""
      className="mb-2 flex w-full items-center justify-between gap-2 px-1.5"
    >
      <label
        htmlFor="free-position-switch"
        className="text-xs text-muted-foreground"
      >
        Free position
      </label>
      <Switch
        id="free-position-switch"
        size="sm"
        checked={checked}
        disabled={!canFree}
        title={
          canFree
            ? checked
              ? "Return to the layout flow"
              : "Position freely, exactly where it is now"
            : "This element can't be positioned freely here"
        }
        onCheckedChange={toggle}
      />
    </div>
  );
};
