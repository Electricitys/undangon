import { describe, expect, it } from "vitest";
import { collectAnimationAssets, usedPresets } from "./collect";

/**
 * What a rendered page costs.
 *
 * The whole feature is meant to be free for the invitations that do not use it,
 * and cheap for the ones that use a little of it. Both are properties of this
 * function, so both are asserted here.
 */

describe("usedPresets", () => {
  it("finds each slot", () => {
    const html =
      '<div data-anim-in="rise" data-anim-loop="float" data-anim-out="sink"></div>';
    expect([...usedPresets(html)].sort()).toEqual(["float", "rise", "sink"]);
  });

  it("does not mistake the options attribute for a preset", () => {
    const html = '<div data-anim-in="fade" data-anim-in-opts="d:900,e:gentle"></div>';
    expect([...usedPresets(html)]).toEqual(["fade"]);
  });

  it("counts a preset once however many elements use it", () => {
    const html = '<i data-anim-in="fade"></i><b data-anim-in="fade"></b>';
    expect(usedPresets(html).size).toBe(1);
  });
});

describe("collectAnimationAssets", () => {
  it("returns nothing for a page that animates nothing", () => {
    expect(collectAnimationAssets("<div class='hero'>Bride &amp; Groom</div>")).toBeNull();
  });

  it("returns nothing for a page naming only presets it does not have", () => {
    // A document from a newer editor. Emitting an empty stylesheet plus a runtime
    // with nothing to drive would be strictly worse than emitting neither.
    expect(collectAnimationAssets('<div data-anim-in="supernova"></div>')).toBeNull();
  });

  it("emits only what the page uses", () => {
    const assets = collectAnimationAssets('<div data-anim-in="rise"></div>')!;

    expect(assets.css).toContain("srg-anim-move");
    expect(assets.css).not.toContain("srg-anim-kenburns");
    expect(assets.script).toContain("<script>");
  });

  it("stays small for a typical design", () => {
    // Four presets across the three slots — more motion than most invitations
    // carry. The budget is 3 KB of CSS; this is the test that notices when a new
    // preset quietly doubles it.
    const html =
      '<div data-anim-in="rise"></div><div data-anim-in="fade"></div>' +
      '<div data-anim-loop="float"></div><div data-anim-out="fade-out"></div>';
    const assets = collectAnimationAssets(html)!;

    expect(assets.css.length).toBeLessThan(3072);
  });
});
