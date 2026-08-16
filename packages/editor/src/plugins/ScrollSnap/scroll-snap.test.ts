import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import {
  HEADLESS_RENDER_OPTIONS,
  DEFAULT_EDITOR_OPTIONS,
} from "../../components/Editor/constants/default-options";
import { RUNTIME_BLOCK_TYPES } from "../../spec/component-types";
import { SCROLL_SNAP_CANVAS_CSS } from "./scroll-snap-css";
import { SCROLLBAR_CLASSES } from "./classes";
import {
  GjsPluginScrollSnap,
  SNAP_PANEL_TYPE,
  SNAP_TYPE,
} from "./grapesjs-plugin";

/**
 * A **headless** editor, deliberately — the same environment
 * `render/render-project-data.ts` builds. Every assertion here therefore also
 * proves the types survive a published-page render: if any part of them reached
 * for `DOMParser`, these tests would throw rather than pass quietly and 500 in
 * production later.
 */
const headless = (projectData?: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginScrollSnap],
    ...(projectData ? { projectData } : {}),
  } as never);

/** The port a block drop produces, appended the way `BlockManager` would. */
const dropPort = (editor: Editor, props: Record<string, unknown> = {}) => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [port] = wrapper.append({ type: SNAP_TYPE, ...props });
  return port!;
};

const classesOf = (component: Component) => component.getClasses();
const panelsOf = (port: Component) => port.components().models;

/** Every class on `component` that any of `names` matches. */
const familyOn = (component: Component, names: string[]) =>
  classesOf(component).filter((name: string) => names.includes(name));

describe("srg-comp-snap-1", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("drops as three panels with the full default class set", () => {
    const port = dropPort(editor);

    expect(panelsOf(port)).toHaveLength(3);
    expect(classesOf(port)).toEqual(
      expect.arrayContaining([
        "srg-snap",
        "flex",
        "relative",
        "motion-reduce:snap-none",
        "flex-col",
        "overflow-y-auto",
        "overflow-x-hidden",
        "snap-y",
        "snap-mandatory",
        "overscroll-y-contain",
        "h-dvh",
        ...SCROLLBAR_CLASSES,
      ]),
    );

    for (const panel of panelsOf(port)) {
      expect(classesOf(panel)).toEqual(
        expect.arrayContaining([
          "srg-snap-panel",
          "relative",
          "w-full",
          "shrink-0",
          "snap-start",
          "snap-always",
          "min-h-dvh",
        ]),
      );
    }
  });

  /**
   * GrapesJS mutates the definition objects it builds from, so a shared constant
   * would make every panel alias one `attributes` object.
   */
  it("gives each panel its own attributes object", () => {
    const port = dropPort(editor);
    const [first, second] = panelsOf(port);

    first!.addClass("bg-rose-50");

    expect(classesOf(first!)).toContain("bg-rose-50");
    expect(classesOf(second!)).not.toContain("bg-rose-50");
  });

  it("flips every axis family at once, leaving exactly one member of each", () => {
    const port = dropPort(editor);
    port.set("axis", "x");

    expect(familyOn(port, ["flex-col", "flex-row"])).toEqual(["flex-row"]);
    expect(familyOn(port, ["overflow-y-auto", "overflow-x-auto"])).toEqual([
      "overflow-x-auto",
    ]);
    expect(familyOn(port, ["overflow-y-hidden", "overflow-x-hidden"])).toEqual([
      "overflow-y-hidden",
    ]);
    expect(familyOn(port, ["snap-x", "snap-y", "snap-both"])).toEqual(["snap-x"]);
    expect(
      familyOn(port, ["overscroll-y-contain", "overscroll-x-contain"]),
    ).toEqual(["overscroll-x-contain"]);
  });

  it("leaves no stale height class after a viewport → fixed → viewport round trip", () => {
    const port = dropPort(editor);

    port.set("snapHeight", "fixed");
    expect(familyOn(port, ["h-dvh", "h-[480px]"])).toEqual(["h-[480px]"]);
    expect(familyOn(panelsOf(port)[0]!, ["min-h-dvh", "min-h-[480px]"])).toEqual(
      ["min-h-[480px]"],
    );

    port.set("snapHeight", "viewport");
    expect(familyOn(port, ["h-dvh", "h-[480px]"])).toEqual(["h-dvh"]);
    expect(familyOn(panelsOf(port)[0]!, ["min-h-dvh", "min-h-[480px]"])).toEqual(
      ["min-h-dvh"],
    );
  });

  /**
   * `h-[abc]` is a class Tailwind emits nothing for — a bug that is invisible
   * until somebody publishes. The clamp is what stops it existing.
   */
  it("sanitizes heightPx rather than emitting an uncompilable class", () => {
    const port = dropPort(editor, { snapHeight: "fixed" });

    port.set("heightPx", "abc");
    expect(classesOf(port)).toContain("h-[480px]");

    port.set("heightPx", 99999);
    expect(classesOf(port)).toContain("h-[2000px]");

    port.set("heightPx", 10);
    expect(classesOf(port)).toContain("h-[120px]");

    // A `select`-style string, which is what a trait actually hands back.
    port.set("heightPx", "600");
    expect(classesOf(port)).toContain("h-[600px]");
    expect(
      classesOf(port).filter((name: string) => name.startsWith("h-[")),
    ).toHaveLength(1);
  });

  it("toggles strictness, snap-stop and the scrollbar family cleanly", () => {
    const port = dropPort(editor);

    port.set("strictness", "proximity");
    expect(familyOn(port, ["snap-mandatory", "snap-proximity"])).toEqual([
      "snap-proximity",
    ]);

    // `snap-normal` is the CSS initial value, so "off" means no class at all.
    port.set("stopAlways", false);
    expect(
      familyOn(panelsOf(port)[0]!, ["snap-always", "snap-normal"]),
    ).toEqual([]);

    // All three scrollbar classes move together, or the hiding is partial.
    port.set("hideScrollbar", false);
    expect(familyOn(port, [...SCROLLBAR_CLASSES])).toEqual([]);
    port.set("hideScrollbar", true);
    expect(familyOn(port, [...SCROLLBAR_CLASSES])).toHaveLength(3);
  });

  /**
   * On a viewport deck the port *is* the page, so containing the scroll chain is
   * right. On a mid-page carousel it is a trap: reaching the last panel would stop
   * the page scrolling dead.
   */
  it("contains the scroll chain only for a viewport deck", () => {
    const port = dropPort(editor);
    expect(classesOf(port)).toContain("overscroll-y-contain");

    port.set("snapHeight", "fixed");
    expect(classesOf(port)).not.toContain("overscroll-y-contain");
  });

  /**
   * The container and the panel both write to a panel's class list. They are safe
   * only because no family appears on both sides — this is what pins that.
   */
  it("keeps per-panel alignment when the container re-syncs", () => {
    const port = dropPort(editor);
    const [first, second, third] = panelsOf(port);

    second!.set("align", "center");
    expect(classesOf(second!)).toContain("snap-center");

    port.set("axis", "x");
    port.set("snapHeight", "fixed");

    expect(familyOn(second!, ["snap-start", "snap-center", "snap-end"])).toEqual([
      "snap-center",
    ]);
    expect(classesOf(first!)).toContain("snap-start");
    expect(classesOf(third!)).toContain("snap-start");
  });

  /** The test that catches a naive `set("class", [...])`. */
  it("never removes a class the designer added", () => {
    const port = dropPort(editor);
    port.addClass(["bg-rose-50", "pt-12"]);
    const panel = panelsOf(port)[0]!;
    panel.addClass("font-serif");

    port.set("axis", "x");
    port.set("snapHeight", "fixed");
    port.set("heightPx", 320);
    port.set("strictness", "proximity");
    port.set("stopAlways", false);
    port.set("hideScrollbar", false);
    port.set("panels", 4);

    expect(classesOf(port)).toEqual(expect.arrayContaining(["bg-rose-50", "pt-12"]));
    expect(classesOf(panelsOf(port)[0]!)).toContain("font-serif");
  });

  describe("panel reconciliation", () => {
    it("grows to the requested count", () => {
      const port = dropPort(editor);
      port.set("panels", 6);
      expect(panelsOf(port)).toHaveLength(6);
    });

    it("re-parents content instead of binning it when shrinking", () => {
      const port = dropPort(editor);
      const last = panelsOf(port)[2]!;
      const [inner] = last.append({ tagName: "p", content: "Terima kasih" });
      const innerId = inner!.getId();

      port.set("panels", 2);

      expect(panelsOf(port)).toHaveLength(2);
      const keeper = panelsOf(port)[1]!;
      const moved = keeper.components().models;
      expect(moved).toHaveLength(1);
      // Identity, not a clone — every style rule the designer wrote is keyed on it.
      expect(moved[0]!.getId()).toBe(innerId);
    });

    it("mirrors a hand-deleted panel back into the trait, unclamped", () => {
      const port = dropPort(editor);
      panelsOf(port)[0]!.remove();
      expect(port.get("panels")).toBe(2);

      // A deck built past the trait's ceiling reports its real size rather than
      // being silently amputated.
      port.components().add(
        Array.from({ length: 12 }, () => ({ type: SNAP_PANEL_TYPE })) as never,
      );
      expect(port.get("panels")).toBe(14);
      expect(panelsOf(port)).toHaveLength(14);
    });
  });

  it("reconciles the one-line generator form", () => {
    const port = dropPort(editor, {
      panels: 4,
      axis: "x",
      snapHeight: "fixed",
      heightPx: 320,
    });

    expect(panelsOf(port)).toHaveLength(4);
    expect(classesOf(port)).toEqual(
      expect.arrayContaining(["flex-row", "snap-x", "h-[320px]"]),
    );
    expect(classesOf(panelsOf(port)[3]!)).toContain("min-h-[320px]");
  });

  it("survives a project-data round trip", () => {
    const port = dropPort(editor, { panels: 4, axis: "x", snapHeight: "fixed" });
    panelsOf(port)[0]!.append({ tagName: "p", content: "Sampai jumpa" });

    const reloaded = headless(editor.getProjectData() as Record<string, unknown>);
    const restored = reloaded.Pages.getSelected()!
      .getMainComponent()
      .components()
      .at(0)!;

    expect(restored.get("type")).toBe(SNAP_TYPE);
    expect(restored.components()).toHaveLength(4);
    expect(classesOf(restored)).toEqual(
      expect.arrayContaining(["flex-row", "snap-x", "h-[480px]"]),
    );
    expect(reloaded.getHtml({ asDocument: false })).toContain("Sampai jumpa");
  });

  /**
   * The `changeProp` contract, asserted rather than commented: seven traits must
   * stay in the model, and the eighth must become a real attribute.
   */
  it("publishes aria-label as an attribute and axis as neither", () => {
    const port = dropPort(editor);
    port.addAttributes({ "aria-label": "Invitation sections" });
    port.set("axis", "x");

    const html = editor.getHtml({ asDocument: false });
    expect(html).toContain('aria-label="Invitation sections"');
    expect(html).not.toContain('axis="x"');
  });

  /**
   * A node that brings its own `attributes.class` replaces the type's default
   * wholesale — and that is a legal generator shape, not an abuse. Before the
   * permanent classes were re-asserted on sync, this published a deck missing
   * `shrink-0` (so every panel collapsed and nothing scrolled) and missing
   * `srg-snap-panel` (so the canvas stylesheet and the port's `droppable`
   * selector both stopped matching).
   */
  it("re-asserts permanent classes on a node that overrode attributes", () => {
    const port = dropPort(editor, {
      attributes: { class: ["bg-white"] },
      components: [
        {
          type: SNAP_PANEL_TYPE,
          attributes: { class: ["flex", "items-center"] },
        },
      ],
    });

    expect(classesOf(port)).toEqual(
      expect.arrayContaining([
        "bg-white",
        "srg-snap",
        "flex",
        "relative",
        "motion-reduce:snap-none",
        "snap-y",
      ]),
    );

    const panel = panelsOf(port)[0]!;
    expect(classesOf(panel)).toEqual(
      expect.arrayContaining([
        "items-center",
        "srg-snap-panel",
        "relative",
        "w-full",
        // The one that silently collapses the whole deck when missing.
        "shrink-0",
        "snap-start",
        "min-h-dvh",
      ]),
    );
  });

  it("is registered as renderable, so it cannot degrade to a bare div", () => {
    expect(RUNTIME_BLOCK_TYPES).toContain(SNAP_TYPE);
    expect(RUNTIME_BLOCK_TYPES).toContain(SNAP_PANEL_TYPE);
  });

  /** The absence that guarantees the canvas sheet cannot reach a published page. */
  it("keeps the canvas stylesheet out of the headless render options", () => {
    expect(HEADLESS_RENDER_OPTIONS.canvasCss).toBeUndefined();
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain(SCROLL_SNAP_CANVAS_CSS);
  });
});
