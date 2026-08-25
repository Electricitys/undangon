import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { snapshotsHeight } from "./freeform";
import {
  DEFAULT_EDITOR_OPTIONS,
  HEADLESS_RENDER_OPTIONS,
} from "../../components/Editor/constants/default-options";
import { EDITOR_DEVICES } from "../../components/Editor/constants/devices";
import {
  DRAG_ATTR,
  FRAME_ATTR,
  FREEPOS_ATTR,
  FREE_POSITION_CANVAS_CSS,
} from "./free-position-canvas-css";
import {
  GjsPluginFreePosition,
  FREE_POSITION_COMMAND,
  FREE_POSITION_ELEMENT_COMMAND,
} from "./grapesjs-plugin";
import {
  canFreePosition,
  elementStyleFor,
  frameStyleFor,
  freeDragVerdict,
  hasCompetingAnchor,
  parseLength,
  dragUnitFor,
  pxToPercent,
  AUTO_FREE_LABEL,
  freePositionOffStyleFor,
  REFUSAL_LABEL,
} from "./free-position";

/** An eligible component, which each case then spoils one field of. */
const eligible = {
  position: "absolute",
  isWrapper: false,
  hasParent: true,
  draggable: true,
  isFluidViewport: false,
  inCollection: false,
  selectionCount: 1,
};

describe("the free-drag verdict", () => {
  it("allows an absolutely positioned, unlocked, single selection", () => {
    expect(freeDragVerdict(eligible)).toEqual({ ok: true });
  });

  it.each([
    ["static", "not-positioned"],
    ["relative", "not-positioned"],
    ["sticky", "not-positioned"],
    ["", "not-positioned"],
    ["fixed", "fixed"],
  ])("refuses position: %s with reason %s", (position, reason) => {
    expect(freeDragVerdict({ ...eligible, position })).toEqual({
      ok: false,
      reason,
    });
  });

  /**
   * `fixed` gets its own reason rather than being folded into `not-positioned`
   * so the label can say something true. Widening to `fixed` later is one entry
   * in `FREE_POSITIONS` — this pins the fact that it is currently a deliberate
   * refusal and not an oversight.
   */
  it("refuses fixed distinctly from unpositioned", () => {
    expect(freeDragVerdict({ ...eligible, position: "fixed" })).not.toEqual(
      freeDragVerdict({ ...eligible, position: "static" }),
    );
  });

  /**
   * `LOCK_PROPS` sets `draggable: false` across a locked block's internals, and
   * `tlb-move` refuses such a component outright. Offering the affordance anyway
   * would be a button that does nothing.
   */
  it("refuses a locked block's internals", () => {
    expect(freeDragVerdict({ ...eligible, draggable: false })).toEqual({
      ok: false,
      reason: "locked",
    });
  });

  /**
   * The `responsive` viewport carries `widthMedia: ""`, so a drag there writes the
   * *base* rule — the same one the phone reads — using coordinates measured at
   * whatever arbitrary width the resizer happened to sit at.
   */
  it("refuses the fluid viewport", () => {
    expect(freeDragVerdict({ ...eligible, isFluidViewport: true })).toEqual({
      ok: false,
      reason: "fluid-viewport",
    });
  });

  /**
   * `#id` rules inside a repeat are mirrored onto every row id by
   * `render/repeat-row-ids.ts`, so one dragged position would stack all N rows on
   * the same spot.
   */
  it("refuses anything inside a collection", () => {
    expect(freeDragVerdict({ ...eligible, inCollection: true })).toEqual({
      ok: false,
      reason: "in-repeat",
    });
  });

  /** `tlb-move` moves `targets[targets.length - 1]` and ignores the rest. */
  it("refuses a multiple selection", () => {
    expect(freeDragVerdict({ ...eligible, selectionCount: 3 })).toEqual({
      ok: false,
      reason: "multi-select",
    });
  });

  it("refuses the page wrapper and anything parentless", () => {
    expect(freeDragVerdict({ ...eligible, isWrapper: true }).ok).toBe(false);
    expect(freeDragVerdict({ ...eligible, hasParent: false }).ok).toBe(false);
  });

  it("has a label for every refusal", () => {
    const reasons = [
      "not-positioned",
      "fixed",
      "fluid-viewport",
      "in-repeat",
      "locked",
      "no-parent",
      "multi-select",
    ] as const;

    for (const reason of reasons) {
      expect(REFUSAL_LABEL[reason]).toBeTruthy();
    }
  });

  /**
   * The auto-free hint is deliberately **not** a refusal label ([ADR 0045]):
   * `not-positioned` is still the verdict the pure layer returns, but the drag now
   * converts it rather than refusing it, so the canvas must not tell the designer
   * to do something the gesture does for them.
   */
  it("keeps the auto-free hint apart from the refusals", () => {
    expect(AUTO_FREE_LABEL).toBeTruthy();
    expect(Object.values(REFUSAL_LABEL)).not.toContain(AUTO_FREE_LABEL);
  });
});

describe("what the Free-position switch writes when turned off", () => {
  /**
   * ⚠️ `static` is written, never cleared ([ADR 0045]): a cleared declaration
   * cannot beat a Tailwind `absolute` class or a rule on another breakpoint, and
   * either would leave the switch visibly stuck ON.
   */
  it("writes an explicit static, not a deletion", () => {
    expect(freePositionOffStyleFor().position).toBe("static");
  });

  it("clears the insets and the axis margins", () => {
    const style = freePositionOffStyleFor();
    for (const key of ["left", "top", "right", "bottom", "margin-inline", "margin-block"]) {
      expect(style[key]).toBe("");
    }
  });

  /**
   * The seeded width is a real declaration in the Size group, and the parent
   * frame's `relative`/`aspect-ratio` may be holding *other* children — one
   * child's toggle must not reach either.
   */
  it("never touches the width or the parent's frame styles", () => {
    const style = freePositionOffStyleFor();
    expect(style).not.toHaveProperty("width");
    expect(style).not.toHaveProperty("height");
    expect(style).not.toHaveProperty("aspect-ratio");
  });
});

describe("offering to free-position", () => {
  const base = { ...eligible, position: "static" };

  it("offers on an unpositioned element", () => {
    expect(canFreePosition(base)).toBe(true);
  });

  /** It already has the drag affordance; a second button would be noise. */
  it("does not offer on an element that is already free", () => {
    expect(canFreePosition({ ...base, position: "absolute" })).toBe(false);
  });

  it("does not offer on a fixed element", () => {
    expect(canFreePosition({ ...base, position: "fixed" })).toBe(false);
  });

  it.each([
    ["locked", { draggable: false }],
    ["fluid viewport", { isFluidViewport: true }],
    ["inside a collection", { inCollection: true }],
    ["the wrapper", { isWrapper: true }],
  ])("does not offer when %s", (_label, patch) => {
    expect(canFreePosition({ ...base, ...patch })).toBe(false);
  });
});

describe("competing anchors", () => {
  /**
   * Writing `left` onto a right-anchored box over-constrains it: the browser keeps
   * both offsets and stretches the box between them, so a drag silently resizes
   * instead of moving. Computed style cannot answer this — it resolves both
   * offsets to used pixels whichever one was specified.
   */
  it("sees a right offset in an id rule", () => {
    expect(hasCompetingAnchor("x", [{ right: "12px" }], "")).toBe(true);
    expect(hasCompetingAnchor("y", [{ bottom: "0" }], "")).toBe(true);
  });

  it("ignores an explicit auto", () => {
    expect(hasCompetingAnchor("x", [{ right: "auto" }], "")).toBe(false);
  });

  it("checks every media in the list, not just the first", () => {
    expect(hasCompetingAnchor("x", [{}, {}, { right: "4px" }], "")).toBe(true);
  });

  /** `inset-0` on the cover block's scrim is the case ADR 0022 was written about. */
  it("sees inset-0 on both axes", () => {
    expect(hasCompetingAnchor("x", [], "absolute inset-0 bg-black/70")).toBe(
      true,
    );
    expect(hasCompetingAnchor("y", [], "absolute inset-0 bg-black/70")).toBe(
      true,
    );
  });

  it.each([
    ["x", "right-4"],
    ["x", "inset-x-0"],
    ["x", "end-2"],
    ["x", "md:right-8"],
    ["y", "bottom-4"],
    ["y", "inset-y-0"],
    ["y", "-bottom-2"],
  ])("sees a %s anchor in the class %s", (axis, className) => {
    expect(hasCompetingAnchor(axis as "x" | "y", [], className)).toBe(true);
  });

  it("does not mistake a left anchor for a right one", () => {
    expect(hasCompetingAnchor("x", [{ left: "10px" }], "left-4 top-2")).toBe(
      false,
    );
    expect(hasCompetingAnchor("y", [{ top: "10px" }], "left-4 top-2")).toBe(
      false,
    );
  });

  /** `bottom-*` is a y anchor and must not leak into the x axis. */
  it("keeps the axes apart", () => {
    expect(hasCompetingAnchor("x", [], "bottom-4")).toBe(false);
    expect(hasCompetingAnchor("y", [], "right-4")).toBe(false);
  });
});

describe("percentages", () => {
  it("converts exactly against a known frame", () => {
    expect(pxToPercent(195, 390)).toBe("50%");
    expect(pxToPercent(0, 390)).toBe("0%");
    expect(pxToPercent(390, 390)).toBe("100%");
  });

  it("rounds to two decimals", () => {
    expect(pxToPercent(1, 3)).toBe("33.33%");
  });

  /** A frame that has not been laid out has no honest answer — never `Infinity%`. */
  it.each([0, -1, NaN, Infinity])("returns empty for basis %s", (basis) => {
    expect(pxToPercent(10, basis)).toBe("");
  });

  it("returns empty for a non-finite measurement", () => {
    expect(pxToPercent(NaN, 390)).toBe("");
  });

  it("parses a length into a number and its unit", () => {
    expect(parseLength("12px")).toEqual({ value: 12, unit: "px" });
    expect(parseLength("-4.5px")).toEqual({ value: -4.5, unit: "px" });
    expect(parseLength("50%")).toEqual({ value: 50, unit: "%" });
    expect(parseLength("2rem")).toEqual({ value: 2, unit: "rem" });
    // A bare zero is legal CSS and carries no unit to preserve.
    expect(parseLength("0")).toEqual({ value: 0, unit: "" });
  });

  /**
   * `null` rather than a guess. A drag claiming to "keep the unit" of
   * `calc(100% - 2rem)` would be inventing one.
   */
  it.each(["auto", "calc(100% - 2rem)", "var(--x)", "", "10px 20px"])(
    "refuses %s",
    (input) => {
      expect(parseLength(input)).toBeNull();
    },
  );

  it("refuses a non-string", () => {
    expect(parseLength(12)).toBeNull();
    expect(parseLength(undefined)).toBeNull();
  });
});

describe("which unit a drag preserves", () => {
  /** The seeded default, and the one whose basis the drag measures. */
  it("defaults to percent when nothing is declared", () => {
    expect(dragUnitFor([], "left")).toBe("%");
    expect(dragUnitFor([{}, {}], "left")).toBe("%");
  });

  it("keeps px when the designer authored px", () => {
    expect(dragUnitFor([{ left: "40px" }], "left")).toBe("px");
  });

  it("keeps percent when the designer authored percent", () => {
    expect(dragUnitFor([{ left: "10%" }], "left")).toBe("%");
  });

  /** Per side: `left` in px must not make `top` px too. */
  it("answers per side", () => {
    const specified = [{ left: "40px", top: "10%" }];
    expect(dragUnitFor(specified, "left")).toBe("px");
    expect(dragUnitFor(specified, "top")).toBe("%");
  });

  /**
   * Last wins, which is the mobile-first cascade — a tablet rule overrides the
   * base one, and `getDeviceMedias` hands them over narrowest first.
   */
  it("lets a wider breakpoint win", () => {
    expect(dragUnitFor([{ left: "10%" }, { left: "40px" }], "left")).toBe("px");
    expect(dragUnitFor([{ left: "40px" }, { left: "10%" }], "left")).toBe("%");
  });

  /** A unit the drag cannot measure a basis for falls back to the default. */
  it.each(["2rem", "5vh", "auto", "calc(100% - 1rem)"])(
    "falls back to percent for %s",
    (value) => {
      expect(dragUnitFor([{ left: value }], "left")).toBe("%");
    },
  );
});

describe("the frame style", () => {
  it("writes only what is missing", () => {
    expect(
      frameStyleFor({
        needsPosition: false,
        needsHeight: false,
        width: 390,
        height: 844,
      }),
    ).toEqual({});
  });

  it("writes position when the parent establishes no containing block", () => {
    expect(
      frameStyleFor({
        needsPosition: true,
        needsHeight: false,
        width: 390,
        height: 844,
      }),
    ).toEqual({ position: "relative" });
  });

  /**
   * `aspect-ratio` rather than a pixel height is the whole reason percentages
   * work: a proportional frame scales with the viewport, so its children hold
   * their relative layout instead of needing a fresh drag per breakpoint.
   */
  it("writes an aspect ratio, never a pixel height", () => {
    const style = frameStyleFor({
      needsPosition: false,
      needsHeight: true,
      width: 390,
      height: 844,
    });

    expect(style["aspect-ratio"]).toBe("390 / 844");
    expect(style.height).toBeUndefined();
    expect(style["min-height"]).toBeUndefined();
  });

  /** An unlaid-out parent would otherwise produce `aspect-ratio: 0 / 0`. */
  it("writes no ratio without a measurement", () => {
    expect(
      frameStyleFor({
        needsPosition: false,
        needsHeight: true,
        width: 0,
        height: 0,
      }),
    ).toEqual({});
  });
});

describe("the element style", () => {
  const measured = {
    left: 39,
    top: 84.4,
    width: 195,
    frameWidth: 390,
    frameHeight: 844,
  };

  it("positions in percentages", () => {
    expect(elementStyleFor(measured)).toEqual({
      position: "absolute",
      "margin-inline": "0",
      "margin-block": "0",
      left: "10%",
      top: "10%",
      width: "50%",
    });
  });

  /**
   * ⚠️ The conversion-jump fix ([ADR 0047]). CSS `left`/`top` offset the *margin*
   * edge, so an `mt-8` element used to land 32px below where it was measured.
   * Explicit zeros, never deletions — a deleted declaration cannot beat a
   * Tailwind margin class, and the jump would quietly return.
   */
  it("zeroes both margin axes so left and top place the measured border box", () => {
    const style = elementStyleFor(measured);
    expect(style["margin-inline"]).toBe("0");
    expect(style["margin-block"]).toBe("0");
  });

  /**
   * Height stays content-driven **for the callers that pass none** — text, per
   * `snapshotsHeight`. An out-of-flow box is shrink-to-fit, so `width` has to be
   * pinned or the element collapses to its text — but pinning a text element's
   * height would clip a longer name or a translated label.
   */
  it("writes no height when none is given", () => {
    expect(elementStyleFor(measured).height).toBeUndefined();
  });

  /** The reported bug: a flex-stretched box lost its height at conversion. */
  it("writes height as a percentage of the frame when given one", () => {
    expect(elementStyleFor({ ...measured, height: 211 }).height).toBe("25%");
  });
});

describe("which types keep a content-driven height", () => {
  it("is text and link, the same asymmetry the resize policy encodes", () => {
    expect(snapshotsHeight("text")).toBe(false);
    expect(snapshotsHeight("link")).toBe(false);
  });

  it("snapshots a plain div, an image and every srg composite", () => {
    expect(snapshotsHeight("")).toBe(true);
    expect(snapshotsHeight("image")).toBe(true);
    expect(snapshotsHeight("srg-comp-columns-1")).toBe(true);
  });
});

/**
 * The sheet with its comments removed — the declarations, and only those.
 *
 * Every assertion below is about what the browser sees. The docblocks in the sheet
 * discuss `position` and `@layer` at length by way of explaining why it emits
 * neither, so asserting against the raw string would test the prose.
 */
const declarations = (): string =>
  FREE_POSITION_CANVAS_CSS.replace(/\/\*[\s\S]*?\*\//g, "");

describe("the canvas sheet", () => {
  /**
   * The one guarantee that keeps every canvas affordance off a published page.
   * `canvasCss` is not in `HEADLESS_RENDER_OPTIONS`, so the render path never
   * builds any of it.
   */
  it("is mounted on canvasCss and absent from the render options", () => {
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain(
      FREE_POSITION_CANVAS_CSS,
    );
    expect(HEADLESS_RENDER_OPTIONS).not.toHaveProperty("canvasCss");
  });

  /**
   * ADR 0022, satisfied by emitting nothing it applies to. `position` is the
   * property that broke the cover block's scrim, and the rest are the layout
   * declarations that would make the canvas stop matching the published page.
   *
   * The two `position: absolute` occurrences that are allowed belong to our own
   * `::after` pseudo-element, which is why they are counted rather than banned.
   */
  it("declares no layout on a designer's own element", () => {
    // Comments first: the docblocks discuss `position` at length, and an assertion
    // that a sheet's *prose* avoids a word is testing nothing.
    const withoutPseudo = declarations().split("::after")[0]!;

    for (const property of [
      "position:",
      "display:",
      "width:",
      "height:",
      "min-height:",
      "transform:",
      "margin:",
      "padding:",
      "float:",
    ]) {
      expect(withoutPseudo).not.toContain(property);
    }
  });

  /**
   * Paint-only rules stay unlayered — ADR 0022 rule 3 — so an `outline-none`
   * utility cannot switch the affordance off. Since nothing here is layered, the
   * sheet must also never invent a layer name (rule 2).
   */
  it("declares no layer", () => {
    expect(FREE_POSITION_CANVAS_CSS).not.toContain("@layer");
  });

  /** With the mode off the sheet is inert, so a document renders as it always did. */
  it("prefixes every rule with the mode attribute", () => {
    const selectors = declarations()
      .split("{")
      .slice(0, -1)
      .map((chunk) => chunk.split("}").pop()!.trim())
      .filter(Boolean);

    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(selector).toContain(`[${FREEPOS_ATTR}]`);
    }
  });

  it("styles the frame and the free element separately", () => {
    expect(FREE_POSITION_CANVAS_CSS).toContain(`[${FRAME_ATTR}]`);
    expect(FREE_POSITION_CANVAS_CSS).toContain(`[${DRAG_ATTR}="free"]`);
  });

  /**
   * "flow" — a static element in a layout container — deliberately has **no rule
   * and no refusal outline** ([ADR 0047]): its drag is a flow reorder and the
   * Sorter's insertion placeholder is the affordance.
   */
  it("gives a flow element no rule and keeps the refusal outline off it", () => {
    const sheet = declarations();
    expect(sheet).not.toMatch(/\[data-srg-drag="flow"\]\s*\{/);
    expect(sheet).toContain(`:not([${DRAG_ATTR}="flow"])`);
  });

  /**
   * The auto-freeable state gets a cursor and nothing else at rest ([ADR 0045]):
   * a resting outline on every static box would be the noise the frame hairline
   * deliberately avoids. On selection it inherits the shared dashed-outline and
   * label rules, which key on the attribute's presence rather than its value.
   */
  it("gives an auto-freeable element a cursor but no resting outline", () => {
    expect(FREE_POSITION_CANVAS_CSS).toContain(`[${DRAG_ATTR}="auto"]`);
    const autoRule = declarations()
      .split(`[${DRAG_ATTR}="auto"]`)[1]!
      .split("}")[0]!;
    expect(autoRule).toContain("cursor: move");
    expect(autoRule).not.toContain("outline");
  });
});

/**
 * A **headless** editor, the environment `render/render-project-data.ts` builds.
 *
 * Headless has no views, so the gate and the gesture are not observable here —
 * which is exactly why the rules above take plain records. What *is* observable is
 * the thing that matters most: what ends up in the saved document.
 */
const headless = (plugins: unknown[] = [GjsPluginFreePosition]): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    // See `box.test.ts`: a headless editor has not built the default sectors, so a
    // selection would throw inside `PropertyNumber.parseValue`. The real editor
    // passes `custom: true` for the same reason.
    styleManager: { custom: true, sectors: [] },
    deviceManager: { devices: EDITOR_DEVICES },
    plugins,
  } as never);

describe("what reaches the saved document", () => {
  let editor: Editor;
  let target: Component;

  beforeEach(() => {
    editor = headless();
    const wrapper = editor.Pages.getSelected()!.getMainComponent();
    target = (wrapper.append({ tagName: "div" }) as Component[])[0]!;
  });

  /**
   * ⚠️ **The regression this whole design exists to prevent.**
   *
   * `Component.setDragMode` is `set('dmode', value)`; the Component default is
   * `dmode: ''`; and `getChangedProps` — what `avoidDefaults: true` runs — deletes
   * only props equal to their default. Unlike `toolbar`, `traits`, `status`, `open`
   * and `delegate`, `dmode` is **not** in `toJSON`'s delete list, so it would be
   * saved, copied into every invitation started from the template, and carried into
   * the marketplace by `serializeBlock`. Nothing would reject it — the data column
   * is `array<object>` — so a customer's invitation would free-drag components with
   * no UI anywhere saying why.
   *
   * Hence the gate mutates `tlb-move`'s options in a `command:run:before` hook
   * instead. If somebody ever "simplifies" that back to `setDragMode`, this fails.
   */
  it("never writes dmode", () => {
    editor.Commands.run(FREE_POSITION_COMMAND);
    editor.select(target);
    editor.Commands.run(FREE_POSITION_ELEMENT_COMMAND, { component: target });
    editor.Commands.stop(FREE_POSITION_COMMAND);

    expect(JSON.stringify(editor.getProjectData())).not.toContain("dmode");
  });

  /**
   * The toolbar is the other thing the plugin writes to a component, and it is
   * only safe because GrapesJS strips it. This pins that: `toJSON` explicitly
   * deletes `toolbar`, which is undocumented and could change in an upgrade.
   */
  it("never persists a toolbar", () => {
    target.set("toolbar" as never, [{ command: "whatever" }] as never);

    expect(target.toJSON()).not.toHaveProperty("toolbar");
    expect(JSON.stringify(editor.getProjectData())).not.toContain("toolbar");
  });

  /**
   * Toggling the mode is a canvas stamp and nothing else — Pattern C. A headless
   * editor has no canvas, so this asserts the other half: the document is
   * byte-identical across a toggle.
   */
  it("leaves the project untouched when toggled", () => {
    const before = JSON.stringify(editor.getProjectData());

    editor.Commands.run(FREE_POSITION_COMMAND);
    editor.Commands.stop(FREE_POSITION_COMMAND);

    expect(JSON.stringify(editor.getProjectData())).toBe(before);
  });
});

describe("where a dragged position lands", () => {
  let editor: Editor;
  let target: Component;

  beforeEach(() => {
    editor = headless([]);
    const wrapper = editor.Pages.getSelected()!.getMainComponent();
    target = (wrapper.append({ tagName: "div" }) as Component[])[0]!;
  });

  /**
   * The mobile-first convention doing the work that makes per-device positions
   * free: GrapesJS writes every style into `em.getCurrentMedia()`, so the same
   * `addStyle` the drag normalizer makes lands unconditionally on the phone and
   * inside `(min-width: 768px)` on the tablet. ADR 0023 §1.
   */
  it("writes the phone position unconditionally", () => {
    editor.setDevice("mobile");
    target.addStyle({ left: "10%", top: "20%" });

    const css = editor.getCss({ keepUnusedStyles: true }) ?? "";
    expect(css).toContain("left:10%");
    expect(css).not.toContain("@media");
  });

  it("writes a tablet position inside a min-width query", () => {
    editor.setDevice("tablet");
    target.addStyle({ left: "30%" });

    expect(editor.getCss({ keepUnusedStyles: true })).toContain(
      "(min-width: 768px)",
    );
  });

  /** A drag on one viewport must not disturb another. */
  it("keeps the two independent", () => {
    editor.setDevice("mobile");
    target.addStyle({ left: "10%" });
    editor.setDevice("tablet");
    target.addStyle({ left: "30%" });

    const css = editor.getCss({ keepUnusedStyles: true }) ?? "";
    expect(css).toContain("left:10%");
    expect(css).toContain("left:30%");
  });
});
