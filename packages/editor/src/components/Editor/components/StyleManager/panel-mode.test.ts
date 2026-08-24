import { describe, expect, it } from "vitest";

import {
  PANEL_MODE_DEFAULT,
  PANEL_MODES,
  coercePanelMode,
} from "./panel-mode";

describe("coercePanelMode", () => {
  it("passes both real modes through", () => {
    expect(coercePanelMode("design")).toBe("design");
    expect(coercePanelMode("css")).toBe("css");
  });

  it("⚠️ falls back to the default for every kind of nothing", () => {
    // The same class of input `clampPanelWidth` had to be taught about: a cleared
    // key, a half-written value, a stale shape from an older build.
    for (const value of [
      undefined,
      null,
      "",
      " ",
      "Design",
      "designer",
      0,
      1,
      [],
      {},
      ["design"],
      { mode: "design" },
      true,
    ]) {
      expect(coercePanelMode(value)).toBe(PANEL_MODE_DEFAULT);
    }
  });

  it("is total: every mode it returns is one it declares", () => {
    for (const value of ["design", "css", "nonsense", null]) {
      expect(PANEL_MODES).toContain(coercePanelMode(value));
    }
  });

  it("defaults to the grouped arrangement", () => {
    expect(PANEL_MODE_DEFAULT).toBe("design");
  });
});
