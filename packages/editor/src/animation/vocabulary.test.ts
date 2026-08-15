import { describe, expect, it } from "vitest";
import {
  ANIM_ATTR,
  clampToRange,
  decodeOpts,
  encodeOpts,
  findPreset,
  hasAnimation,
  PARAM_RANGE,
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

  it("clamps a typed value to the same bounds the panel does", () => {
    // `clampToRange` is what the input calls; `decodeOpts` is what storage
    // calls. They must agree, or a field would accept what storage discards.
    expect(clampToRange(99_999, PARAM_RANGE.duration)).toBe(
      decodeOpts("in", "rise", "d:99999").duration,
    );
    expect(clampToRange(-5, PARAM_RANGE.distance)).toBe(
      decodeOpts("in", "rise", "dist:-5").distance,
    );
  });

  it("clamps a number that is out of range", () => {
    expect(decodeOpts("in", "rise", "d:999999").duration).toBe(
      PARAM_RANGE.duration.max,
    );
    expect(decodeOpts("in", "rise", "dist:-40").distance).toBe(
      PARAM_RANGE.distance.min,
    );
  });

  it("gives a loop its own, much longer duration range", () => {
    expect(decodeOpts("loop", "float", "d:18000").duration).toBe(18000);
    // The same value on an entrance is far outside what that slider offers.
    expect(decodeOpts("in", "rise", "d:18000").duration).toBe(
      PARAM_RANGE.duration.max,
    );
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
