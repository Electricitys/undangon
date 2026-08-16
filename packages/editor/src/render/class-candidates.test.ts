import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { extractClassCandidates } from "./class-candidates";

/**
 * The escaping half of these tests is driven off **real `editor.getHtml()`
 * output**, not hand-written fixtures.
 *
 * A hand-written `class="[&amp;>*]:gap-4"` asserts what the author believed
 * GrapesJS does, and keeps passing after GrapesJS changes it — which is the one
 * failure this module exists to catch. Rendering the markup means the test breaks
 * on a library upgrade that moves the goalposts, which is what it is for.
 */
const renderClasses = (classes: string[]): string => {
  const editor: Editor = grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
  } as never);
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  wrapper.append({ tagName: "div", attributes: { class: classes } });
  return editor.getHtml({ asDocument: false, tag: "div" });
};

describe("extractClassCandidates", () => {
  it("recovers an arbitrary variant that getHtml escaped", () => {
    const html = renderClasses(["[&::-webkit-scrollbar]:hidden", "flex"]);

    // The premise: GrapesJS really does escape the ampersand.
    expect(html).toContain("&amp;::-webkit-scrollbar");
    expect(html).not.toContain('class="[&::-webkit-scrollbar]:hidden');

    expect(extractClassCandidates(html)).toEqual(
      expect.arrayContaining(["[&::-webkit-scrollbar]:hidden", "flex"]),
    );
  });

  it("recovers a child-combinator variant (& and > both escaped)", () => {
    const html = renderClasses(["[&>*]:shrink-0"]);

    expect(html).toContain("&amp;&gt;*");
    expect(extractClassCandidates(html)).toContain("[&>*]:shrink-0");
  });

  it("does not double-decode: &amp;gt; is a literal &gt;, not >", () => {
    // Not reachable through `renderClasses` — the point is the decode order
    // itself, so the input has to be stated directly.
    expect(extractClassCandidates('<div class="a&amp;gt;b"></div>')).toEqual([
      "a&gt;b",
    ]);
  });

  it("leaves plain classes alone and de-duplicates across elements", () => {
    const html =
      '<div class="flex gap-2"></div><div class="gap-2  p-4"></div>';

    const candidates = extractClassCandidates(html);
    expect(candidates.sort()).toEqual(["flex", "gap-2", "p-4"]);
  });

  it("returns nothing for markup with no class attribute", () => {
    expect(extractClassCandidates("<div></div>")).toEqual([]);
  });
});
