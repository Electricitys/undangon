import type { Component, Editor } from "grapesjs";

import { RESPONSIVE_DEVICE_ID } from "../../components/Editor/constants/devices";
import { isCollection, isCollectionItem } from "../../blocks/collection-item";
import { LOADER_ATTR } from "../../loader/vocabulary";
import { canFreePosition, freeDragVerdict } from "./free-position";
import { FREEFORM_ATTR } from "./freeform";
import { DRAG_ATTR } from "./free-position-canvas-css";

/**
 * The mode toggle's command id.
 *
 * Declared here rather than in `grapesjs-plugin.ts` so this module can be read
 * by the canvas indicator without importing the plugin — the plugin imports it
 * back and re-exports it, so every existing `FREE_POSITION_COMMAND` import keeps
 * resolving.
 */
export const FREE_POSITION_COMMAND = "designer:free-position";

/**
 * The one-shot conversion's command id, here for the same reason as the mode's:
 * the *Free position* switch in the Style panel reads it without importing the
 * plugin, and the plugin imports it back and re-exports it.
 */
export const FREE_POSITION_ELEMENT_COMMAND = "designer:free-position-element";

/** The Freeform container toggle's command id ([ADR 0047]) — same housing rule. */
export const FREEFORM_CONTAINER_COMMAND = "designer:freeform-container";

/**
 * The loading screen is refused **by name**: `loader-canvas-css.ts` asserts its
 * position with `!important` while the published sheet does not, so a drag would
 * appear to do nothing in the editor and quietly stop the splash being an overlay
 * for guests.
 */
export const DENY_SELECTOR = `[${LOADER_ATTR}]`;

/**
 * "Can this element be freed?", asked from outside the plugin.
 *
 * The verdict itself has always lived in the pure `canFreePosition`; what lived
 * only inside the plugin's closure were the five readings it needs. The canvas
 * indicator has to ask the same question to decide whether to offer the action,
 * and re-deriving any of these would be a second answer that can disagree — so
 * they moved out here rather than being copied.
 *
 * Everything is read **live** and nothing is cached, for the reason the plugin
 * already gives: a cached verdict goes stale on a class edit, a device switch, a
 * lock toggle or a Tailwind recompile, each of which is something a designer does
 * mid-session before wondering why the affordance stopped matching what they see.
 */

/** Whether designer mode is currently on. */
export const designerModeIsOn = (editor: Editor): boolean =>
  editor.Commands.isActive(FREE_POSITION_COMMAND);

/**
 * The component's element, **only if it is an Element**.
 *
 * A `textnode` component's `getEl()` hands back a DOM `Text`, which is
 * `isConnected` and passes an existence check but has no `getAttribute` — so it
 * throws on first use rather than being skipped.
 */
export const elementOf = (component: Component): HTMLElement | undefined => {
  const el = (component as { getEl?: () => Node | undefined }).getEl?.();
  return el?.nodeType === 1 ? (el as HTMLElement) : undefined;
};

const effectivePosition = (el: HTMLElement): string =>
  el.ownerDocument?.defaultView?.getComputedStyle(el).position ?? "static";

const isFluidViewport = (editor: Editor): boolean =>
  editor.Devices.getSelected()?.get("id") === RESPONSIVE_DEVICE_ID;

const inCollection = (component: Component): boolean => {
  let node: Component | undefined = component;
  while (node) {
    if (isCollection(node) || isCollectionItem(node)) return true;
    node = node.parent();
  }
  return false;
};

export const isDenied = (el: HTMLElement): boolean =>
  el.matches(DENY_SELECTOR) || !!el.closest(DENY_SELECTOR);

/** Whether *Free position* would do anything for this component, right now. */
export const canFreePositionNow = (
  editor: Editor,
  component: Component,
): boolean => {
  const el = elementOf(component);
  if (!el || isDenied(el)) return false;

  return canFreePosition({
    position: effectivePosition(el),
    isWrapper: component.get("type") === "wrapper",
    hasParent: !!component.parent(),
    draggable: component.get("draggable") === true,
    isFluidViewport: isFluidViewport(editor),
    inCollection: inCollection(component),
  });
};

/**
 * Whether the element is *already* free, read off the attribute the plugin
 * stamps — so this needs no second opinion about what "free" means.
 */
export const isFreePositioned = (component: Component): boolean =>
  elementOf(component)?.getAttribute(DRAG_ATTR) === "free";

/**
 * Whether this element has at least one absolutely-positioned element child.
 *
 * The **derivation half** of the freeform question ([ADR 0047]): a container
 * visibly holding floating children *is* a freeform canvas, whether or not anyone
 * ever pressed the toggle — which is what keeps every document built before the
 * attribute existed behaving the way its designer left it. Text nodes are skipped
 * (`children`, not `childNodes`); only computed `absolute` counts, because a
 * `fixed` child was never positioned against this container.
 */
export const hasAbsoluteElementChild = (el: HTMLElement): boolean => {
  const view = el.ownerDocument?.defaultView;
  if (!view) return false;
  for (const child of Array.from(el.children)) {
    if (view.getComputedStyle(child as HTMLElement).position === "absolute") {
      return true;
    }
  }
  return false;
};

/**
 * Whether this container arranges its children freely.
 *
 * The attribute wins (read from `getAttributes()` — the model, never the DOM,
 * for the staleness reason above), and the derivation covers everything older
 * than the attribute. Never cached: a class edit or an undo can change the
 * answer, and a cached verdict going stale is the exact failure the plugin's own
 * docblocks warn about.
 */
export const isFreeformContainer = (container: Component): boolean => {
  const attributes = container.getAttributes?.() as
    | Record<string, unknown>
    | undefined;
  if (attributes && attributes[FREEFORM_ATTR] != null) return true;

  const el = elementOf(container);
  return !!el && hasAbsoluteElementChild(el);
};

/**
 * Whether a drag on this component lands in a freeform container.
 *
 * The **direct parent** decides, not the nearest freeform ancestor and not the
 * `offsetParent`: the flow Sorter reorders within the direct parent's children,
 * so it is the only honest owner of "what does dragging a child of mine mean".
 * A layout row inside a freeform poster still sorts its own children.
 */
export const inFreeformContainer = (component: Component): boolean => {
  const parent = component.parent();
  return !!parent && isFreeformContainer(parent);
};

/**
 * Whether a **free drag** would work on this component right now.
 *
 * The companion to {@link canFreePositionNow}: that one answers "could this be
 * freed", this one answers "is it free *and* draggable". The selection handle needs
 * the second to decide whether its move grip is live.
 *
 * ⚠️ **Ask this rather than reading {@link DRAG_ATTR}.** The plugin stamps that
 * attribute from a `queueMicrotask` flush, so immediately after a selection — or
 * after *Free position* runs — it has not landed yet, and a caller that renders
 * from it renders the wrong answer once and never hears about the correction,
 * because a raw DOM write is not a React signal. {@link isFreePositioned} is for
 * asking what the canvas is currently *showing*, not for deciding behaviour.
 *
 * `selectionCount` is read live, so a multiple selection refuses here exactly as
 * it does in the plugin — `tlb-move` moves only the last target and ignores the
 * rest.
 */
export const canFreeDragNow = (
  editor: Editor,
  component: Component,
): boolean => {
  const el = elementOf(component);
  if (!el || isDenied(el)) return false;

  const verdict = freeDragVerdict({
    position: effectivePosition(el),
    isWrapper: component.get("type") === "wrapper",
    hasParent: !!component.parent(),
    draggable: component.get("draggable") === true,
    isFluidViewport: isFluidViewport(editor),
    inCollection: inCollection(component),
    selectionCount: editor.getSelectedAll().length,
  });

  /*
   * Free, or freeable by the drag itself — but only **inside a freeform
   * container** ([ADR 0047] narrowing [ADR 0045]): in a layout container a static
   * element's drag goes to the flow Sorter, and the grip stays a passive badge
   * there for the same reason it does with the mode off.
   */
  return (
    verdict.ok ||
    (verdict.reason === "not-positioned" && inFreeformContainer(component))
  );
};
