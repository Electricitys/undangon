// @vitest-environment jsdom
import "../../test/dom";

import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { DEFAULT_EDITOR_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginColumns } from "../Columns/grapesjs-plugin";
import { GjsPluginLink, WRAP_IN_LINK_COMMAND, canWrapInLink } from "./grapesjs-plugin";

/**
 * ⚠️ **jsdom, not headless — and this is the one plugin suite that has to be.**
 *
 * Every other plugin here runs against `HEADLESS_RENDER_OPTIONS` on purpose, as a
 * standing guard that nothing reaches for `DOMParser` (ADR 0007). This command
 * cannot: its wrap branch reads `getComputedStyle(el).display` to decide whether
 * the anchor needs `display: block`, and headless builds no views, so `getEl()`
 * is `undefined` and the branch is untestable. The sanitiser half *is* covered
 * headlessly — see the render test at the bottom, which is what actually pins the
 * published-page behaviour.
 */
const editorFor = (): Editor =>
  grapesjs.init({
    ...DEFAULT_EDITOR_OPTIONS,
    container: document.createElement("div"),
    // The CDN script tag and the stylesheet are the canvas' business and neither
    // loads under jsdom; dropping them keeps the frame from waiting on them.
    canvas: {},
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginLink, GjsPluginColumns],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

const append = (editor: Editor, def: object): Component =>
  (wrapper(editor).append(def as never) as Component[])[0]!;

const linkIn = (editor: Editor): Component | undefined =>
  wrapper(editor).findType("link")[0];

describe("the link type", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = editorFor();
  });

  it("marks href bindable, which is what draws the bind button", () => {
    const link = append(editor, { type: "link" });
    const href = link.getTrait("href");

    // `TraitPropertyField` renders the button on `Boolean(canRef) && isBindable`.
    // Without this the whole feature is a text box.
    expect(href.get("canRef" as never)).toBe(true);
  });

  it("keeps core's other two traits", () => {
    const link = append(editor, { type: "link" });
    const names = link.getTraits().map((trait) => trait.get("name"));

    expect(names).toEqual(["title", "href", "target"]);
  });

  describe("its published markup", () => {
    it("emits an href it recognises", () => {
      append(editor, {
        type: "link",
        attributes: { href: "https://undangon.id/rsvp" },
      });

      expect(editor.getHtml()).toContain('href="https://undangon.id/rsvp"');
    });

    it("drops a javascript: href entirely rather than cleaning it", () => {
      append(editor, {
        type: "link",
        attributes: { href: "javascript:alert(1)", title: "Tap" },
      });

      const html = editor.getHtml();
      expect(html).not.toContain("javascript");
      expect(html).not.toContain("href");
      // The rest of the element survives: an inert anchor is visible and fixable.
      expect(html).toContain('title="Tap"');
    });

    it("adds rel to a new-tab link", () => {
      append(editor, {
        type: "link",
        attributes: { href: "https://undangon.id", target: "_blank" },
      });

      expect(editor.getHtml()).toContain('rel="noopener noreferrer"');
    });

    it("leaves a same-tab link without rel", () => {
      append(editor, {
        type: "link",
        attributes: { href: "https://undangon.id" },
      });

      expect(editor.getHtml()).not.toContain("rel=");
    });
  });

  describe("a bound href", () => {
    /**
     * The point of the whole feature, and the assertion that pins the two halves
     * together: a resolver written into `attributes` has to **survive a save** as
     * a resolver, not as whatever it happened to resolve to at the time.
     *
     * `Component.toJSON` passes the *resolved* attributes down, and it is
     * `StyleableModel.toJSON` → `ModelDataResolverWatchers.getProps` that swaps
     * the resolver back in. That is a two-layer contract with nothing else in this
     * repo depending on it, so it gets a test of its own.
     */
    it("round-trips through toJSON as a resolver", () => {
      const link = append(editor, { type: "link" });
      link.addAttributes({
        href: { type: "data-variable", path: "content.rsvpUrl" },
      } as never);

      const json = link.toJSON() as {
        attributes?: Record<string, unknown>;
      };
      const href = json.attributes?.href as Record<string, unknown>;

      expect(href?.type).toBe("data-variable");
      expect(href?.path).toBe("content.rsvpUrl");
    });

    it("is refused at render if it resolves to something unsafe", () => {
      const link = append(editor, { type: "link" });
      // Nothing resolves it here, so `getAttrToHTML` sees the resolver object
      // itself. A non-string is not a safe href, so the attribute is dropped —
      // which is the behaviour that matters: an unresolvable binding publishes an
      // inert anchor, never a raw `[object Object]`.
      link.addAttributes({
        href: { type: "data-variable", path: "content.missing" },
      } as never);

      expect(editor.getHtml()).not.toContain("object Object");
    });
  });
});

describe("making something a link", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = editorFor();
  });

  const run = (component: Component) =>
    editor.Commands.run(WRAP_IN_LINK_COMMAND, { component });

  it("wraps a plain element, keeping its identity and its styles", () => {
    const box = append(editor, { tagName: "div", components: "Tap me" });
    box.addStyle({ color: "red" });
    const id = box.getId();

    run(box);

    const link = linkIn(editor)!;
    expect(link.components().at(0)).toBe(box);
    // Re-parented, never rebuilt — so every `#id` rule still matches.
    expect(box.getId()).toBe(id);
    expect(editor.Css.getIdRule(id)?.getStyle().color).toBe("red");
  });

  it("converts a button in place, keeping its id so its styles still match", () => {
    const button = append(editor, {
      tagName: "button",
      components: "RSVP",
    });
    button.addStyle({ "background-color": "gold" });
    const id = button.getId();

    run(button);

    const link = linkIn(editor)!;
    // A conversion, not a wrap: no nested interactive content.
    expect(link.get("tagName")).toBe("a");
    expect(link.getId()).toBe(id);
    expect(link.getInnerHTML()).toContain("RSVP");
    expect(editor.Css.getIdRule(id)?.getStyle()["background-color"]).toBe(
      "gold",
    );
    expect(wrapper(editor).findType("button")).toHaveLength(0);
  });

  /**
   * The two regressions the conversion shipped with, kept as their own tests
   * because both looked *correct* in the component tree and were only visible on
   * screen. Each was found by the assertions above and neither is obvious from
   * reading GrapesJS' API surface.
   */
  it("keeps a per-breakpoint style, not just the base rule", () => {
    const button = append(editor, { tagName: "button" });
    const id = button.getId();
    editor.Css.setIdRule(id, { "font-size": "24px" } as never, {
      mediaText: "(min-width: 992px)",
    });
    editor.Css.setIdRule(id, { color: "blue" } as never, { state: "hover" });

    run(button);

    expect(
      editor.Css.getIdRule(id, { mediaText: "(min-width: 992px)" })?.getStyle()[
        "font-size"
      ],
    ).toBe("24px");
    expect(editor.Css.getIdRule(id, { state: "hover" })?.getStyle().color).toBe(
      "blue",
    );
  });

  it("keeps the children, which a shallow toJSON silently drops", () => {
    // `Model.toJSON` is `_.clone(attributes)`, so `json.components` is the live
    // collection and `remove()` empties it before `append` reads it. This asserted
    // `<a><div></div></a>` before the clone went in.
    const button = append(editor, {
      tagName: "button",
      components: [{ tagName: "span", components: "RSVP" }],
    });

    run(button);

    expect(linkIn(editor)!.getInnerHTML()).toContain("<span");
    expect(linkIn(editor)!.getInnerHTML()).toContain("RSVP");
  });

  it("gives a converted button a display, so it does not collapse to inline", () => {
    const button = append(editor, { tagName: "button" });

    run(button);

    expect(linkIn(editor)!.getStyle().display).toBe("inline-block");
  });

  it("leaves an explicit display alone", () => {
    const button = append(editor, { tagName: "button" });
    button.addStyle({ display: "flex" });

    run(button);

    expect(linkIn(editor)!.getStyle().display).toBe("flex");
  });

  it("selects the link, so the href trait is one panel away", () => {
    const box = append(editor, { tagName: "div" });

    run(box);

    expect(editor.getSelected()).toBe(linkIn(editor));
  });

  describe("and when it refuses", () => {
    it("refuses the page wrapper — there is nothing to link", () => {
      expect(canWrapInLink(editor, wrapper(editor))).toBe(false);
    });

    it("refuses something already inside a link", () => {
      const box = append(editor, { tagName: "div", components: "Tap" });
      run(box);

      expect(canWrapInLink(editor, box)).toBe(false);
      expect(canWrapInLink(editor, linkIn(editor)!)).toBe(false);
    });

    it("refuses a component whose draggable restricts where it may live", () => {
      // A Columns cell declares `draggable: ".srg-layout-row"`, so it is not a
      // legal child of an anchor. This is also what enforces the block lock.
      const row = append(
        editor,
        editor.BlockManager.get("srg-columns-1")!.get("content") as never,
      );
      const cell = row.components().at(0)!;

      expect(cell.get("draggable")).toBeTruthy();
      expect(canWrapInLink(editor, cell)).toBe(false);
    });

    it("does nothing when it refuses, rather than half-wrapping", () => {
      const before = wrapper(editor).components().length;
      run(wrapper(editor));

      expect(wrapper(editor).components().length).toBe(before);
      expect(linkIn(editor)).toBeUndefined();
    });
  });
});
