import { describe, expect, it } from "vitest";
import {
  ANIM_ATTR,
  clampToRange,
  clampTyped,
  decodeOpts,
  encodeOpts,
  findPreset,
  hasAnimation,
  PARAM_RANGE,
  parseTimeInput,
  TYPED_MAX,
  PRESETS,
  readAnimationAttributes,
  slotDefaults,
  type SlotId,
} from "./vocabulary";

/**
 * The attribute encoding.
 *
 * Everything here is about what happens to a document that was not written by
 * the current panel: an older vocabulary, a hand-edited attribute, a fragment
 * pasted from another design. None of those should be able to produce anything
 * worse than a preset playing at its defaults, because the alternative is an
 * element that never appears.
 */

describe("encodeOpts", () => {
  it("writes nothing when everything is default", () => {
    expect(encodeOpts("in", slotDefaults("in", "rise"))).toBe("");
  });

  it("writes only what differs", () => {
    const config = { ...slotDefaults("in", "rise"), duration: 1200 };
    expect(encodeOpts("in", config)).toBe("d:1200");
  });

  it("ignores parameters the preset does not have", () => {
    // Fade has no distance, so a stale distance must not survive a preset change.
    const config = { ...slotDefaults("in", "fade"), distance: 96, delay: 200 };
    expect(encodeOpts("in", config)).toBe("dl:200");
  });

  it("writes nothing for a preset that does not exist", () => {
    expect(encodeOpts("in", slotDefaults("in", "nope"))).toBe("");
  });
});

describe("decodeOpts", () => {
  it("round-trips every preset's own parameters", () => {
    for (const preset of PRESETS) {
      const config = {
        ...slotDefaults(preset.slot, preset.id),
        duration: preset.slot === "loop" ? 6500 : 1150,
        delay: 250,
        easing: "gentle" as const,
        distance: 64,
        direction: "left" as const,
        intensity: 80,
      };

      const decoded = decodeOpts(
        preset.slot,
        preset.id,
        encodeOpts(preset.slot, config),
      );

      for (const param of preset.params) {
        const field = param === "easing" ? "easing" : param;
        expect(
          decoded[field as keyof typeof decoded],
          `${preset.id}.${param}`,
        ).toEqual(config[field as keyof typeof config]);
      }
    }
  });

  it("keeps a typed value that does not sit on the slider's step", () => {
    // The whole point of the free-text field: the slider snaps to 50ms, so 725
    // was previously unreachable. It has to survive storage, or the panel would
    // be showing a number that changes when the document is reopened.
    const typed = { ...slotDefaults("in", "rise"), duration: 725, distance: 37 };
    const decoded = decodeOpts("in", "rise", encodeOpts("in", typed));

    expect(decoded.duration).toBe(725);
    expect(decoded.distance).toBe(37);
  });

  it("clamps a typed value to the same bounds the panel's box does", () => {
    // `clampTyped` is what the input calls; `decodeOpts` is what storage calls.
    // They must agree, or a field would accept what storage discards.
    //
    // ⚠️ The pair is `clampTyped`, **not** `clampToRange`: the box is free to
    // exceed the slider, so storage has to be too. Clamping a decode to the
    // slider's 2000 is how a typed `8s` would silently become `2s` the next time
    // the document was opened.
    expect(clampTyped(99_999, "duration")).toBe(
      decodeOpts("in", "rise", "d:99999").duration,
    );
    expect(clampTyped(-5, "distance")).toBe(
      decodeOpts("in", "rise", "dist:-5").distance,
    );
  });

  it("clamps a number that is out of range", () => {
    expect(decodeOpts("in", "rise", "d:999999").duration).toBe(
      TYPED_MAX.duration,
    );
    expect(decodeOpts("in", "rise", "dist:-40").distance).toBe(
      // The floor is still the slider's — only the ceiling was raised.
      PARAM_RANGE.distance.min,
    );
  });

  it("gives a loop its own, much longer duration ceiling", () => {
    expect(decodeOpts("loop", "float", "d:18000").duration).toBe(18000);
    // 18s survives on an entrance too now — it is past that slider's end but
    // well inside what a designer may type. The ceilings are what differ.
    expect(decodeOpts("in", "rise", "d:18000").duration).toBe(18000);
    expect(decodeOpts("in", "rise", "d:45000").duration).toBe(
      TYPED_MAX.duration,
    );
    expect(decodeOpts("loop", "float", "d:45000").duration).toBe(45000);
  });

  it("falls back rather than breaking on nonsense", () => {
    const defaults = slotDefaults("in", "rise");
    const decoded = decodeOpts(
      "in",
      "rise",
      "d:abc,e:bouncy,dir:sideways,zz:9,nocolon",
    );
    expect(decoded).toEqual(defaults);
  });

  it("survives an empty or absent attribute", () => {
    expect(decodeOpts("in", "rise", "")).toEqual(slotDefaults("in", "rise"));
    expect(decodeOpts("in", "rise", null)).toEqual(slotDefaults("in", "rise"));
  });
});

describe("readAnimationAttributes", () => {
  it("reads a fully configured element", () => {
    const config = readAnimationAttributes({
      [ANIM_ATTR.trigger]: "cover",
      [ANIM_ATTR.in]: "rise",
      [ANIM_ATTR.inOpts]: "d:900",
      [ANIM_ATTR.loop]: "float",
      [ANIM_ATTR.out]: "sink",
      [ANIM_ATTR.replay]: "1",
      [ANIM_ATTR.stagger]: "80",
    });

    expect(config.trigger).toBe("cover");
    expect(config.in?.preset).toBe("rise");
    expect(config.in?.duration).toBe(900);
    expect(config.loop?.preset).toBe("float");
    expect(config.out?.preset).toBe("sink");
    expect(config.replay).toBe(true);
    expect(config.stagger).toBe(80);
    expect(hasAnimation(config)).toBe(true);
  });

  it("reads a bare element as no animation", () => {
    const config = readAnimationAttributes({ class: "srg-cover" });
    expect(hasAnimation(config)).toBe(false);
    expect(config.in).toBeNull();
    expect(config.stagger).toBeNull();
  });

  it("reads an unknown preset as no animation, not as a broken one", () => {
    // A design saved by a newer editor must degrade to a still page, never to an
    // element stuck at frame 0 of an animation that does not exist.
    const config = readAnimationAttributes({ [ANIM_ATTR.in]: "supernova" });
    expect(config.in).toBeNull();
  });

  it("reads an unknown trigger as the default", () => {
    expect(readAnimationAttributes({ [ANIM_ATTR.trigger]: "telepathy" }).trigger).toBe(
      "view",
    );
  });

  it("puts a preset in the slot it belongs to and nowhere else", () => {
    // `fade` is an entrance and `fade-out` an exit; neither may cross over.
    expect(readAnimationAttributes({ [ANIM_ATTR.out]: "fade" }).out).toBeNull();
    expect(readAnimationAttributes({ [ANIM_ATTR.in]: "fade-out" }).in).toBeNull();
  });
});

describe("the preset table", () => {
  it("has no duplicate ids within a slot", () => {
    for (const slot of ["in", "loop", "out"] as SlotId[]) {
      const ids = PRESETS.filter((preset) => preset.slot === slot).map(
        (preset) => preset.id,
      );
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("declares duration on every preset", () => {
    // The panel always offers a speed control; a preset without one would render
    // an editor with a slot the designer cannot adjust at all.
    for (const preset of PRESETS) expect(preset.params).toContain("duration");
  });

  it("finds a preset only in its own slot", () => {
    expect(findPreset("in", "rise")?.label).toBe("Rise");
    expect(findPreset("loop", "rise")).toBeNull();
    expect(findPreset("in", null)).toBeNull();
  });
});

describe("reading a typed time", () => {
  /**
   * ⚠️ Milliseconds are canonical and `s` never reaches storage. Three consumers
   * downstream assume a bare ms integer: the runtime appends `"ms"` itself,
   * `applyStagger` does `parseFloat` on the property it just wrote, and the
   * published-page e2e pins the literal `d:150`. Normalising here is what keeps
   * all three true.
   */
  it("normalises every spelling to milliseconds", () => {
    expect(parseTimeInput("700", 0)).toBe(700);
    expect(parseTimeInput("700ms", 0)).toBe(700);
    expect(parseTimeInput("1.5s", 0)).toBe(1500);
    expect(parseTimeInput(".5s", 0)).toBe(500);
    expect(parseTimeInput("2s", 0)).toBe(2000);
  });

  it("treats a bare number as milliseconds, because storage always has", () => {
    expect(parseTimeInput("900", 0)).toBe(900);
  });

  it("adjusts rather than replaces on a relative value", () => {
    expect(parseTimeInput("+200", 700)).toBe(900);
    expect(parseTimeInput("-100", 700)).toBe(600);
    // …in whichever unit the designer wrote it.
    expect(parseTimeInput("-0.1s", 700)).toBe(600);
    expect(parseTimeInput("+1s", 700)).toBe(1700);
  });

  it("tolerates the whitespace a paste brings with it", () => {
    expect(parseTimeInput("  1.5s  ", 0)).toBe(1500);
  });

  /**
   * `null` rather than a guess. A unit outside `TIME_UNITS` reaches
   * `parseValueInput` as `raw`, and inventing a number from it would write
   * something the designer never typed.
   */
  it("refuses what it cannot read, instead of guessing", () => {
    expect(parseTimeInput("2h", 0)).toBeNull();
    expect(parseTimeInput("2m", 0)).toBeNull();
    expect(parseTimeInput("abc", 0)).toBeNull();
    expect(parseTimeInput("", 0)).toBeNull();
    expect(parseTimeInput("   ", 0)).toBeNull();
    expect(parseTimeInput("1.5px", 0)).toBeNull();
  });
});

describe("how far a typed value may go", () => {
  it("lets a typed value out of the slider's range", () => {
    // The complaint that started this: 8s was unreachable because the duration
    // slider stops at 2s.
    expect(clampTyped(8000, "duration")).toBe(8000);
    expect(clampTyped(8000, "delay")).toBe(8000);
    expect(clampToRange(8000, PARAM_RANGE.duration)).toBe(2000);
  });

  it("still holds a ceiling, because past it a typo is likelier", () => {
    expect(clampTyped(99_999, "duration")).toBe(TYPED_MAX.duration);
    expect(clampTyped(99_999, "stagger")).toBe(TYPED_MAX.stagger);
    expect(clampTyped(999_999, "loopDuration")).toBe(TYPED_MAX.loopDuration);
  });

  it("keeps the slider's floor — only the ceiling was raised", () => {
    expect(clampTyped(-500, "duration")).toBe(PARAM_RANGE.duration.min);
    expect(clampTyped(-1, "delay")).toBe(PARAM_RANGE.delay.min);
  });

  /** Storage is whole milliseconds, so `1.5s` lands as 1500 and not 1500.0001. */
  it("rounds to a whole millisecond", () => {
    expect(clampTyped(724.6, "duration")).toBe(725);
    expect(Number.isInteger(clampTyped(parseTimeInput("1.4995s", 0)!, "duration"))).toBe(true);
  });

  it("survives the round trip through storage at its new reach", () => {
    const typed = { ...slotDefaults("in", "rise"), duration: 8000 };
    const decoded = decodeOpts("in", "rise", encodeOpts("in", typed));
    expect(decoded.duration).toBe(8000);
  });
});
