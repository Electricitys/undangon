import { describe, expect, it } from "vitest";
import { buildAnimationCss, KEYFRAME_NAMES } from "./animation-css";
import { animationScript } from "./runtime";
import { EASINGS, PRESETS } from "./vocabulary";

/**
 * The stylesheet's two contracts.
 *
 * **Drift** — a preset whose keyframe was renamed, or a keyframe nobody
 * references, produces an element that silently does not move. Neither shows up
 * in a type check, and neither shows up on the canvas until a designer picks
 * that one preset.
 *
 * **Safety** — nothing outside a keyframe may hide an element. The hidden state
 * has to come from `data-anim-state`, which only the runtime writes, because a
 * published page is injected with `dangerouslySetInnerHTML` and a page whose
 * script never ran must render complete rather than blank. That property is
 * asserted here, in CSS, and not only in the runtime, because CSS is what ships
 * when the runtime does not.
 */

const allPresets = PRESETS.map((preset) => preset.id);

/** The stylesheet with every `@keyframes … { … }` block removed. */
const withoutKeyframes = (css: string): string => {
  let out = "";
  let index = 0;

  while (index < css.length) {
    const start = css.indexOf("@keyframes", index);
    if (start < 0) {
      out += css.slice(index);
      break;
    }

    out += css.slice(index, start);

    let depth = 0;
    let cursor = css.indexOf("{", start);
    for (; cursor < css.length; cursor++) {
      if (css[cursor] === "{") depth++;
      else if (css[cursor] === "}" && --depth === 0) break;
    }
    index = cursor + 1;
  }

  return out;
};

describe("buildAnimationCss", () => {
  it("emits nothing for a page that animates nothing", () => {
    expect(buildAnimationCss([])).toBe("");
    expect(buildAnimationCss(["not-a-preset"])).toBe("");
  });

  it("emits only the presets the page uses", () => {
    const css = buildAnimationCss(["rise"]);

    expect(css).toContain("@keyframes srg-anim-move{");
    expect(css).toContain('[data-anim-in="rise"]{--ain-name:srg-anim-move}');
    // The other twenty presets cost this page nothing.
    expect(css).not.toContain("srg-anim-kenburns");
    // …and neither does the loop lifecycle. (`data-anim-loop` still appears in
    // the reduced-motion selector, which is one blanket rule for all three slots.)
    expect(css).not.toContain("--alp-name");
  });

  it("emits one keyframe when two presets share it", () => {
    const css = buildAnimationCss(["zoom-soft", "settle"]);
    expect(css.match(/@keyframes srg-anim-scale\{/g)).toHaveLength(1);
    // …and still distinguishes them, through the starting scale.
    expect(css).toContain("--ain-s:calc(1 - var(--ain-i, 50) / 100 * 0.12)");
    expect(css).toContain("--ain-s:calc(1 + var(--ain-i, 50) / 100 * 0.12)");
  });

  describe("drift between the vocabulary and the stylesheet", () => {
    it("gives every preset a keyframe that exists", () => {
      for (const preset of PRESETS) {
        expect(KEYFRAME_NAMES, `${preset.id} names a missing keyframe`).toContain(
          preset.keyframe,
        );
        expect(buildAnimationCss([preset.id])).toContain(
          `@keyframes ${preset.keyframe}{`,
        );
      }
    });

    it("leaves no keyframe unreferenced", () => {
      const referenced = new Set(PRESETS.map((preset) => preset.keyframe));
      for (const name of KEYFRAME_NAMES) {
        expect(referenced, `${name} is emitted but nothing uses it`).toContain(
          name,
        );
      }
    });

    it("names every keyframe with the srg-anim- prefix", () => {
      // The runtime ignores any `animationend` whose name lacks it, so a stray
      // name would leave that element stuck mid-lifecycle.
      for (const name of KEYFRAME_NAMES) expect(name.startsWith("srg-anim-")).toBe(true);
    });
  });

  describe("the no-JavaScript safety property", () => {
    const css = buildAnimationCss(allPresets);
    const rules = withoutKeyframes(css);

    it("declares no opacity, transform, filter or clip-path outside a keyframe", () => {
      for (const property of ["opacity", "transform:", "filter", "clip-path"]) {
        expect(rules, `${property} is declared in a plain rule`).not.toContain(
          property,
        );
      }
    });

    it("gates every animation on a state only the runtime writes", () => {
      // Each selector that turns an animation on must name `data-anim-state`.
      for (const block of rules.split("}")) {
        if (!block.includes("animation-name")) continue;
        expect(block).toContain("data-anim-state");
      }
    });

    it("hides an element only by pausing it at its own first frame", () => {
      expect(rules).toContain(
        '[data-anim-in][data-anim-state="pending"]{animation-play-state:paused}',
      );
    });

    it("resolves to no animation when the custom property is unset", () => {
      // `animation-name: var(--ain-name)` with nothing set computes to `none`,
      // so a stray state attribute cannot animate anything on its own.
      expect(rules).toContain("animation-name:var(--ain-name)");
    });
  });

  it("turns everything off for a guest who asked for less motion", () => {
    const css = buildAnimationCss(allPresets);
    expect(css).toContain(
      "@media (prefers-reduced-motion: reduce){" +
        "[data-anim-in],[data-anim-loop],[data-anim-out]{animation:none !important}}",
    );
  });

  it("is deterministic", () => {
    expect(buildAnimationCss(["rise", "float"])).toBe(
      buildAnimationCss(["float", "rise"]),
    );
  });
});

describe("animationScript", () => {
  it("carries the vocabulary's easing curves rather than a second copy", () => {
    const script = animationScript();
    for (const easing of EASINGS) {
      expect(script).toContain(easing.value);
      expect(script).toContain(`"${easing.id}"`);
    }
  });

  it("carries the vocabulary's slot defaults", () => {
    const script = animationScript();
    // 700ms entrance, 4000ms loop, 500ms exit — the numbers `slotDefaults` holds.
    expect(script).toContain('"d":700');
    expect(script).toContain('"d":4000');
    expect(script).toContain('"d":500');
  });

  it("cannot close its own script element", () => {
    const script = animationScript();
    const closing = script.match(/<\/script>/g) ?? [];
    expect(closing).toHaveLength(1);
    expect(script.endsWith("</script>")).toBe(true);
  });

  it("ships no comments or indentation to the guest", () => {
    const body = animationScript().slice("<script>".length, -"</script>".length);
    expect(body).not.toContain("/*");
    expect(body).not.toContain("//");
    expect(body).not.toContain("\t");
    // ~9.9 KB today, down from ~14 KB unstripped, and roughly 3 KB on the wire
    // once the server compresses it. The guard is a doubling alarm, not a target.
    expect(body.length).toBeLessThan(11_000);
  });

  it("is still valid JavaScript after stripping", () => {
    // The stripper cannot see a regex literal and would read `/x/` as a comment.
    // The runtime has none today; parsing the output is what catches the day it
    // does, here rather than on a published page.
    const body = animationScript().slice("<script>".length, -"</script>".length);
    expect(() => new Function(body.replace(/<\\\//g, "</"))).not.toThrow();
  });

  it("checks reduced motion before it touches the document", () => {
    const script = animationScript();
    const guard = script.indexOf("prefers-reduced-motion");
    const firstWrite = script.indexOf("setAttribute");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(firstWrite);
  });
});
