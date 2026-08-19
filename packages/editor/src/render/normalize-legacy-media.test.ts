import { describe, expect, it } from "vitest";
import {
  LEGACY_MOBILE_MEDIA,
  normalizeLegacyMedia,
  normalizeLegacyMediaRules,
} from "./normalize-legacy-media";

type Rule = {
  selectors: string[];
  style: Record<string, string>;
  mediaText?: string;
  atRuleType?: string;
};

const rule = (extra: Partial<Rule> = {}): Rule => ({
  selectors: ["#hero"],
  style: { padding: "8px" },
  ...extra,
});

describe("normalizeLegacyMedia", () => {
  it("promotes the legacy phone query to base", () => {
    const out = normalizeLegacyMedia({
      styles: [rule({ mediaText: LEGACY_MOBILE_MEDIA, atRuleType: "media" })],
    });

    expect(out.styles[0]).not.toHaveProperty("mediaText");
    expect(out.styles[0]?.style).toEqual({ padding: "8px" });
  });

  it("leaves every other query alone", () => {
    const styles = [
      rule({ mediaText: "(min-width: 768px)" }),
      rule({ mediaText: "(max-width: 768px)" }),
      rule({ mediaText: "(prefers-reduced-motion: reduce)" }),
    ];

    expect(normalizeLegacyMedia({ styles }).styles).toEqual(styles);
  });

  it("is idempotent", () => {
    const once = normalizeLegacyMedia({
      styles: [rule({ mediaText: LEGACY_MOBILE_MEDIA })],
    });
    expect(normalizeLegacyMedia(once)).toBe(once);
  });

  /**
   * Both call sites pass memoized data — the editor holds it in a `useMemo`, and
   * the render path gets it from a cached fetch. A new identity for an unchanged
   * project would re-run an editor init for nothing.
   */
  it("returns the same object when nothing changed", () => {
    const data = { styles: [rule({ mediaText: "(min-width: 1024px)" })] };
    expect(normalizeLegacyMedia(data)).toBe(data);

    const noStyles = { pages: [], styles: undefined };
    expect(normalizeLegacyMedia(noStyles)).toBe(noStyles);
  });

  it("does not mutate the rule it repairs", () => {
    const original = rule({ mediaText: LEGACY_MOBILE_MEDIA });
    normalizeLegacyMediaRules([original]);
    expect(original.mediaText).toBe(LEGACY_MOBILE_MEDIA);
  });
});
