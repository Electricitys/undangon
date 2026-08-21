import type { Editor, Property, PropertyComposite } from "grapesjs";

import { getDeviceMedias } from "../../../../../helper/device-medias";

/** One breakpoint's declarations for the selected component, in the current state. */
export interface BreakpointStyle {
  media: ReturnType<typeof getDeviceMedias>[number];
  /** The rule's declarations. `{}` when the rule does not exist yet. */
  style: Record<string, unknown>;
  /** True for the breakpoint the canvas is on — Responsive counts as base. */
  isCurrent: boolean;
}

export interface BreakpointStylesValue {
  /** Narrowest first, so "wider" is a suffix of the list. */
  breakpoints: BreakpointStyle[];
  /** Absent when nothing is selected. */
  current?: BreakpointStyle;
}

export const EMPTY_BREAKPOINT_STYLES: BreakpointStylesValue = {
  breakpoints: [],
};

/**
 * Every breakpoint's `#id` rule for the selected component, in the current state.
 *
 * Because `componentFirst: true` and `avoidInlineStyle` is left at its default,
 * every Style Manager edit lands in `#<componentId>` under the selected device's
 * media — so the id rule is the whole story. See ADR 0023 for why those medias
 * are `min-width` and why the phone is the base.
 *
 * Read once for the whole panel (`BreakpointStylesProvider`) rather than once per
 * field: `getIdRule` scans the rule collection, the panel has upwards of forty
 * fields, and it re-renders on every keystroke that reaches GrapesJS.
 */
export const readBreakpoints = (editor: Editor): BreakpointStylesValue => {
  const componentId = editor.getSelected()?.getId();
  if (!componentId) return EMPTY_BREAKPOINT_STYLES;

  const state = editor.Selectors.getState() || "";
  const currentWidthMedia = editor.Devices.getSelected()?.getWidthMedia() || "";

  const breakpoints = getDeviceMedias(editor).map<BreakpointStyle>((media) => ({
    media,
    // `Css.getIdRule` rather than `component.getStyle({ mediaText })` for the
    // reason `plugins/FreePosition` gives: the latter reaches the same rule but
    // is not typed for a `mediaText`, and a cast would hide the day that changes.
    style:
      (editor.Css.getIdRule(componentId, {
        mediaText: media.mediaText,
        state,
      })?.getStyle() as Record<string, unknown>) ?? {},
    isCurrent: media.widthMedia === currentWidthMedia,
  }));

  return {
    breakpoints,
    current: breakpoints.find((breakpoint) => breakpoint.isCurrent),
  };
};

/** A breakpoint that carries a value for the property being rendered. */
export interface PropertyBreakpoint {
  breakpoint: BreakpointStyle;
  /** The declaration that actually carries it — not always the property's own name. */
  matchedKey: string;
  value: string;
  /** True when the value was found under a shorthand rather than under this property. */
  isShorthand: boolean;
  /** True when this breakpoint is wider than the one the canvas is on. */
  isWider: boolean;
}

export interface PropertyBreakpoints {
  /** Every breakpoint other than the current one that defines this property. */
  others: PropertyBreakpoint[];
  hasOthers: boolean;
  /** Set on the breakpoint the canvas is on, rather than inherited from a narrower one. */
  isSetHere: boolean;
  /**
   * The nearest **wider** breakpoint that overrides this property, if any — the
   * reason an edit here can appear to do nothing.
   */
  maskedBy: PropertyBreakpoint | null;
}

const NONE: PropertyBreakpoints = {
  others: [],
  hasOthers: false,
  isSetHere: false,
  maskedBy: null,
};

/**
 * Every declaration key that could be carrying this property's value, most
 * specific first.
 *
 * A child of a *combined* composite never appears under its own name: editing
 * Padding writes one `padding: 8px 16px` declaration (`fields/field-composite.tsx`
 * calls `addStyle` with the shorthand), so a `padding-top` field looking only for
 * `padding-top` would report "not set anywhere" while the value is plainly on
 * screen. The reverse happens with a *detached* composite, where the children are
 * written individually and the parent name never appears — so a composite asks
 * about its own children too.
 *
 * Order matters: an exact match must win, because it is the one the property can
 * clear by itself.
 */
export const candidateKeys = (prop: Property): string[] => {
  const keys = [prop.getName()];

  const parent = prop.getParent?.();
  if (parent) keys.push(parent.getName());

  const children = (prop as PropertyComposite).getProperties?.();
  if (children) keys.push(...children.map((child) => child.getName()));

  return keys;
};

/** GrapesJS keeps bookkeeping under `__`-prefixed keys; they are not declarations. */
const isDeclared = (style: Record<string, unknown>, key: string) => {
  if (key.startsWith("__")) return false;
  const value = style[key];
  return value !== undefined && value !== null && value !== "";
};

/**
 * Which other breakpoints define this property, and whether one of them is
 * quietly winning.
 *
 * Key lookups against the panel-wide snapshot, so the cost does not grow with
 * the number of fields asking.
 */
export const matchPropertyBreakpoints = (
  prop: Property,
  { breakpoints, current }: BreakpointStylesValue,
): PropertyBreakpoints => {
  // `hasValue({ noParent: true })` rather than `canClear()`: the two agree for a
  // standalone property, but on a composite child `canClear` defers to the parent
  // and answers about the whole shorthand.
  const isSetHere = prop.hasValue({ noParent: true });

  if (!current || breakpoints.length < 2) return { ...NONE, isSetHere };

  const ownName = prop.getName();
  const keys = candidateKeys(prop);
  const currentWidth = current.media.minWidth;

  const others = breakpoints
    .filter((breakpoint) => !breakpoint.isCurrent)
    .flatMap<PropertyBreakpoint>((breakpoint) => {
      const matchedKey = keys.find((key) => isDeclared(breakpoint.style, key));
      if (!matchedKey) return [];

      return [
        {
          breakpoint,
          matchedKey,
          value: String(breakpoint.style[matchedKey]),
          isShorthand: matchedKey !== ownName,
          isWider: breakpoint.media.minWidth > currentWidth,
        },
      ];
    });

  // `breakpoints` is narrowest-first, so the first wider one is the nearest —
  // the breakpoint that takes over as soon as the viewport grows, and therefore
  // the one worth naming.
  const maskedBy = others.find((other) => other.isWider) ?? null;

  return { others, hasOthers: others.length > 0, isSetHere, maskedBy };
};
