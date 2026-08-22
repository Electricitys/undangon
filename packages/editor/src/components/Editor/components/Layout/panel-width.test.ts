import { describe, expect, it } from "vitest";
import {
  PANEL_WIDTH_DEFAULT,
  PANEL_WIDTH_MAX,
  PANEL_WIDTH_MIN,
  clampPanelWidth,
} from "./panel-width";

/**
 * The clamp is the only logic in the resize that is not pointer bookkeeping, and
 * the only one whose input is untrusted: the width comes back from `localStorage`,
 * where a stale key, a hand-edited value or a half-written string all arrive as
 * something that is not a number.
 */
describe("clampPanelWidth", () => {
  it("passes a sensible width through, rounded", () => {
    expect(clampPanelWidth(320)).toBe(320);
    // A fractional width leaves the panel's border straddling a device pixel.
    expect(clampPanelWidth(320.4)).toBe(320);
    expect(clampPanelWidth(320.6)).toBe(321);
  });

  it("holds at both ends", () => {
    expect(clampPanelWidth(PANEL_WIDTH_MIN - 200)).toBe(PANEL_WIDTH_MIN);
    expect(clampPanelWidth(PANEL_WIDTH_MAX + 900)).toBe(PANEL_WIDTH_MAX);
    expect(clampPanelWidth(0)).toBe(PANEL_WIDTH_MIN);
    expect(clampPanelWidth(-1)).toBe(PANEL_WIDTH_MIN);
  });

  /**
   * ⚠️ The reason this is a function rather than a `Math.min(Math.max(…))` at the
   * call site: `NaN` survives both of those, and a `NaN` reaching `style.width`
   * collapses the panel to nothing with no error anywhere.
   */
  it("falls back to the default for anything that is not a number", () => {
    for (const value of [NaN, undefined, null, "", "wide", {}, [], Infinity]) {
      expect(clampPanelWidth(value)).toBe(PANEL_WIDTH_DEFAULT);
    }
  });

  it("still reads a numeric string, which is what JSON round-trips can yield", () => {
    expect(clampPanelWidth("340")).toBe(340);
  });

  it("defaults to what the panel was before it could be resized", () => {
    // `w-75` = 18.75rem = 300px, so nothing moves for anyone on upgrade.
    expect(PANEL_WIDTH_DEFAULT).toBe(300);
    expect(clampPanelWidth(PANEL_WIDTH_DEFAULT)).toBe(PANEL_WIDTH_DEFAULT);
  });
});
