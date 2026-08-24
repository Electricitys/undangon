import type { Component, Editor } from "grapesjs";

import { getDeviceMedias } from "./device-medias";

/**
 * Every `#id` declaration that applies to a component, one bag per breakpoint,
 * **base first**.
 *
 * ## Why specified and not computed
 *
 * `getComputedStyle` resolves `left` and `right` to the same used pixels, and `%`
 * and `px` to the same number — so it cannot tell a left-anchored box from a
 * right-anchored one, or a proportional offset from a fixed one. Every question
 * about *what the designer wrote* has to come from the declarations.
 *
 * Base-first ordering is the mobile-first cascade ([ADR 0023]), so a reader that
 * wants the effective value takes the **last** non-empty one.
 *
 * ## Why `Css.getIdRule`
 *
 * `component.getStyle()` answers for the currently selected device only, and
 * `component.getStyle({ mediaText })` reaches the same rule but is not typed for
 * it — a cast would hide the day that changes. `avoidInlineStyle` is on and
 * `componentFirst: true` is set, so every Style Manager edit lands in
 * `#<componentId>` under some media: the id rule is the whole story.
 *
 * Lifted out of `plugins/FreePosition/grapesjs-plugin.ts`, where it was a closure,
 * once it had four callers: the drag's unit resolution, the competing-anchor check,
 * and now the constraint reader and the constraint pad.
 */
export const specifiedStyles = (
  editor: Editor,
  component: Component,
): Record<string, unknown>[] =>
  getDeviceMedias(editor).map(
    ({ mediaText }) =>
      (editor.Css.getIdRule(component.getId(), { mediaText })?.getStyle() ??
        {}) as Record<string, unknown>,
  );
