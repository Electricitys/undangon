import type { Component, Editor } from "grapesjs";

import { closestGroupBoundary, isGroupBoundary } from "../../blocks/lock";
import { canWrapInBox } from "../../plugins/Box/grapesjs-plugin";
import { canWrapInLink } from "../../plugins/Link/grapesjs-plugin";
import { convertsToLink } from "../../plugins/Link/link";

/**
 * What a menu may offer for one component — asked once, per open, by every surface.
 *
 * Lives here rather than in `plugins/Layers` because three surfaces ask it now — the
 * Layers row, the canvas right-click and the canvas indicator — and a canvas feature
 * importing from the Layers plugin is the wrong dependency direction.
 *
 * Separated from the menu that renders it for the reason the toolbar buttons gave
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
export type ComponentActionSet = {
  /** A block boundary: the lock and the drill both apply to it. */
  isBlock: boolean;
  /** …and it has internals to look inside. */
  canDrill: boolean;
  canWrap: boolean;
  /**
   * Whether the link action would produce something legal — the same verdict
   * `core:wrap-in-link` reaches, read from the plugin rather than restated.
   */
  canLink: boolean;
  /**
   * …and which of the two things it would do. A `<button>` **becomes** an anchor;
   * a box gets one **around** it. Two outcomes, so two labels — a single "Wrap in
   * link" would be false half the time it was shown.
   *
   * ⚠️ Reads `convertsToLink`, **not** `isInteractiveTag`. Those answer different
   * questions, and using the second here labelled a `video` *Turn into link* for
   * an action that rebuilt it as an anchor and threw the video away. `canLink` now
   * refuses that case outright, so this only ever describes a real conversion.
   */
  linkConverts: boolean;
  canDuplicate: boolean;
  canDelete: boolean;
  /** Saving a *page* as a block is what a template already is. */
  canSaveAsBlock: boolean;
  /**
   * Hiding writes `display: none` into the saved project and the published page
   * (`docs/RISKS.md {#layers-visibility-publishes}`). On the page wrapper that
   * is not "hide this element", it is "publish a blank invitation" — so the root
   * is refused here rather than left to whoever renders the item.
   */
  canHide: boolean;
};

export const componentActions = (
  editor: Editor,
  component: Component,
): ComponentActionSet => {
  const isBlock = isGroupBoundary(component);
  // The page wrapper answers `true` to plenty of these and must be offered none
  // of them: there is nothing above it to wrap into, and it cannot be removed.
  const isRoot = component.get("type") === "wrapper" || !component.parent();

  return {
    isBlock,
    canDrill: isBlock && component.components().length > 0,
    canWrap: !isRoot && canWrapInBox(editor, component),
    canLink: !isRoot && canWrapInLink(editor, component),
    linkConverts: convertsToLink(component.get("tagName")),
    canDuplicate: !isRoot && !!component.get("copyable"),
    canDelete: !isRoot && !!component.get("removable"),
    canSaveAsBlock: !isRoot,
    canHide: !isRoot,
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
