"use client";

import type { Property } from "grapesjs";

import { useBreakpointStyles } from "./breakpoint-styles-context";
import {
  matchPropertyBreakpoints,
  type PropertyBreakpoints,
} from "./breakpoint-styles";

/**
 * Which other breakpoints define this property.
 *
 * Deliberately **not** memoized. A `Property` is a Backbone model mutated in
 * place, so its identity is no signal that its value is unchanged, and the whole
 * computation is a handful of key lookups over at most three objects — cheaper
 * than the dependency array that would be needed to make a memo honest.
 */
export function usePropertyBreakpoints(prop: Property): PropertyBreakpoints {
  return matchPropertyBreakpoints(prop, useBreakpointStyles());
}
