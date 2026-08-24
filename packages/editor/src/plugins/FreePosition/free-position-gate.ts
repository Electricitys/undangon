import type { Component, Editor } from "grapesjs";

import { RESPONSIVE_DEVICE_ID } from "../../components/Editor/constants/devices";
import { isCollection, isCollectionItem } from "../../blocks/collection-item";
import { LOADER_ATTR } from "../../loader/vocabulary";
import { canFreePosition, freeDragVerdict } from "./free-position";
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

  // Free, **or freeable by the drag itself**: `not-positioned` is the one refusal
  // the gesture converts on the way ([ADR 0045]), so a grip that stayed dead on a
  // static element would deny a drag the canvas is about to allow.
  return verdict.ok || verdict.reason === "not-positioned";
};
