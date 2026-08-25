import { FC, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import { Switch } from "@repo/ui/components/ui/switch";

import {
  FREEFORM_CONTAINER_COMMAND,
  isFreeformContainer,
} from "../../../../../plugins/FreePosition/free-position-gate";
import { canBeFreeformContainer } from "../../../../../plugins/FreePosition/freeform";
import { RESPONSIVE_DEVICE_ID } from "../../../constants/devices";
import { isCollection, isCollectionItem } from "../../../../../blocks/collection-item";

/**
 * The *Freeform* switch — a container's layout mode, asked as a question
 * ([ADR 0047]).
 *
 * ON converts every in-flow child at its exact rendered place and size (the
 * measured conversion, batched); dragging inside then moves children freely.
 * OFF returns every absolutely-positioned child to the layout flow. Either way
 * the whole batch is one ⌘Z.
 *
 * ## Gates
 *
 * Renders nothing where `FREEFORM_CONTAINER_COMMAND` is not registered — the
 * plugin-set gate the Free-position switch uses, so the invitation editor never
 * shows a control that could not work. Eligibility is `canBeFreeformContainer`,
 * an **allow-list** (a plain Box, a snap panel): a wrong "no" costs nothing,
 * while a wrong "yes" would let OFF write `static` onto a cover block's scrim.
 * Checked state reads the merged predicate — attribute or derived — so the
 * panel can never disagree with the gesture the canvas will actually run.
 */
export const FreeformToggle: FC = () => {
  const editor = useEditor();
  const [, bump] = useState(0);

  useEffect(() => {
    const refresh = () => bump((n) => n + 1);
    // `component:update:attributes` matters here: the checked state reads an
    // attribute, and the pad's usual list would miss the toggle's own write.
    const events =
      "component:selected component:deselected component:styleUpdate " +
      "component:update:attributes device:select undo redo";
    editor.on(events, refresh);
    return () => {
      editor.off(events, refresh);
    };
  }, [editor]);

  if (!editor.Commands.has(FREEFORM_CONTAINER_COMMAND)) return null;

  const selected = editor.getSelected();
  const el = selected?.getEl?.() as HTMLElement | undefined;
  if (!selected || !el || el.nodeType !== 1) return null;

  const elementChildCount = selected
    .components()
    .filter((child: Component) => {
      const childEl = child.getEl?.() as Node | undefined;
      return !!childEl && childEl.nodeType === 1;
    }).length;

  const checked = isFreeformContainer(selected);

  const eligible = canBeFreeformContainer({
    type: (selected.get("type") as string) ?? "",
    isWrapper: selected.get("type") === "wrapper",
    inCollection: (() => {
      let node: Component | undefined = selected;
      while (node) {
        if (isCollection(node) || isCollectionItem(node)) return true;
        node = node.parent();
      }
      return false;
    })(),
    isFluidViewport:
      editor.Devices.getSelected()?.get("id") === RESPONSIVE_DEVICE_ID,
    elementChildCount,
    isFreeform: checked,
  });

  if (!eligible) return null;

  const toggle = (next: boolean) => {
    const component = editor.getSelected();
    if (!component) return;
    editor.runCommand(FREEFORM_CONTAINER_COMMAND, { component, on: next });
  };

  return (
    <div
      data-freeform-toggle=""
      className="mb-2 flex w-full items-center justify-between gap-2 px-1.5"
    >
      <label
        htmlFor="freeform-container-switch"
        className="text-xs text-muted-foreground"
      >
        Freeform
      </label>
      <Switch
        id="freeform-container-switch"
        size="sm"
        checked={checked}
        title={
          checked
            ? "Return the children to the layout flow"
            : "Position the children freely, exactly where they are now"
        }
        onCheckedChange={toggle}
      />
    </div>
  );
};
