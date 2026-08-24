import { describe, expect, it } from "vitest";
import {
  LEFT_PANEL,
  PANEL_WIDTH_DEFAULT,
  PANEL_WIDTH_MAX,
  PANEL_WIDTH_MIN,
  RIGHT_PANEL,
  clampPanelWidth,
  clampWidth,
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

/**
 * Two panels now, with different bounds and their own stored keys. `clampWidth` is
 * the shared clamp; `clampPanelWidth` above is the left panel's bound instance and
 * stays as it was so nothing that already called it has to change.
 */
describe("clampWidth", () => {
  it("applies each panel's own bounds", () => {
    // The right panel's floor is higher: below it the two-column field grid in the
    // Style panel's design arrangement has no second column.
    expect(clampWidth(RIGHT_PANEL, 100)).toBe(RIGHT_PANEL.min);
    expect(clampWidth(LEFT_PANEL, 100)).toBe(LEFT_PANEL.min);
    expect(RIGHT_PANEL.min).toBeGreaterThan(LEFT_PANEL.min);

    // And its ceiling is lower: it sits between the canvas and the window edge,
    // so every pixel it takes comes off the thing being designed.
    expect(clampWidth(RIGHT_PANEL, 9999)).toBe(RIGHT_PANEL.max);
    expect(clampWidth(LEFT_PANEL, 9999)).toBe(LEFT_PANEL.max);
    expect(RIGHT_PANEL.max).toBeLessThan(LEFT_PANEL.max);
  });

  it("agrees with clampPanelWidth for the left panel", () => {
    for (const value of [100, 240, 300, 420, 560, 9999, "320", null, "", []]) {
      expect(clampWidth(LEFT_PANEL, value)).toBe(clampPanelWidth(value));
    }
  });

  it("⚠️ falls back to each panel's default, never to its minimum", () => {
    // `null`, `""` and `[]` all coerce to a finite 0 under a bare `Number()`,
    // which would clamp to the *floor* and silently reopen the panel at its
    // narrowest. Same trap `clampPanelWidth` was taught about.
    for (const value of [null, undefined, "", "  ", [], {}, NaN, "abc"]) {
      expect(clampWidth(RIGHT_PANEL, value)).toBe(RIGHT_PANEL.default);
      expect(clampWidth(LEFT_PANEL, value)).toBe(LEFT_PANEL.default);
    }
  });

  it("keeps the right panel's default at what `max-w-70` was", () => {
    // 280px, so nothing moves for anyone who never drags the edge.
    expect(RIGHT_PANEL.default).toBe(280);
    expect(clampWidth(RIGHT_PANEL, RIGHT_PANEL.default)).toBe(280);
  });

  it("gives the two panels distinct storage keys", () => {
    expect(RIGHT_PANEL.key).not.toBe(LEFT_PANEL.key);
  });

  it("rounds, like the left panel's clamp", () => {
    expect(clampWidth(RIGHT_PANEL, 300.4)).toBe(300);
    expect(clampWidth(RIGHT_PANEL, 300.6)).toBe(301);
  });
});
