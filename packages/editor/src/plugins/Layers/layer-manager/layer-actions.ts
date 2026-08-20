import type { Component, Editor } from "grapesjs";

import { closestGroupBoundary, isGroupBoundary } from "../../../blocks/lock";
import { canWrapInBox } from "../../Box/grapesjs-plugin";

/**
 * What the context menu may offer for one component — asked once, per open.
 *
 * Separated from the menu that renders it for the reason the toolbar buttons give
 * ("a button that does nothing is worse than no button"): every one of these
 * refusals is a real component in this codebase, and each is easier to get wrong
 * than to state. A menu that offers *Delete* on a repeat's template item is
 * offering to break the block permanently ([ADR 0014]), and one that offers
 * *Duplicate* inside a locked block is offering something `core:copy` will
 * silently decline.
 *
 * Read straight off the model rather than duplicated: `removable` and `copyable`
 * are the same two flags `LOCK_PROPS` writes and the same two GrapesJS' own
 * toolbar consults, so a block locked by a designer, a template item, and a
 * marketplace block bought locked all answer correctly without knowing about any
 * of them.
 */
export type LayerActionSet = {
  /** A block boundary: the lock and the drill both apply to it. */
  isBlock: boolean;
  /** …and it has internals to look inside. */
  canDrill: boolean;
  canWrap: boolean;
  canDuplicate: boolean;
  canDelete: boolean;
  /** Saving a *page* as a block is what a template already is. */
  canSaveAsBlock: boolean;
};

export const layerActions = (
  editor: Editor,
  component: Component,
): LayerActionSet => {
  const isBlock = isGroupBoundary(component);
  // The page wrapper answers `true` to plenty of these and must be offered none
  // of them: there is nothing above it to wrap into, and it cannot be removed.
  const isRoot = component.get("type") === "wrapper" || !component.parent();

  return {
    isBlock,
    canDrill: isBlock && component.components().length > 0,
    canWrap: !isRoot && canWrapInBox(editor, component),
    canDuplicate: !isRoot && !!component.get("copyable"),
    canDelete: !isRoot && !!component.get("removable"),
    canSaveAsBlock: !isRoot,
  };
};

/**
 * Does what a block's own padlock does, and where the padlock is not.
 *
 * Resolving **upward** is the whole point — the same rule
 * `core:toggle-block-lock` follows. Right-clicking the heading you have just
 * found you cannot move is exactly when you want the lock, and that heading is
 * not the block; the block is three parents up and its row may be scrolled out
 * of sight.
 */
export const lockTargetOf = (component: Component): Component | null =>
  closestGroupBoundary(component);
