import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginColumns } from "../Columns/grapesjs-plugin";
import { GjsPluginEmptyState } from "./grapesjs-plugin";
import { EMPTY_STATE_CSS } from "./empty-state-css";
import {
  COLLAPSED_ATTR,
  EMPTY_ATTR,
  EMPTY_OK_ATTR,
  EMPTY_TEXT_ATTR,
  emptyDropTargetLabel,
  emptyTextLabel,
} from "./rules";

/**
 * The package has no jsdom config, so these run in node — which is why the
 * plugin's decisions live in `rules.ts` as pure functions of the model. What is
 * asserted here is *who* gets an affordance and *what it says*; the DOM writes
 * themselves are three `setAttribute` calls behind those answers.
 *
 * Headless is also the environment `render/render-project-data.ts` builds, so the
 * serialization tests below prove the real invariant: none of this can reach a
 * published page.
 */
const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginColumns, GjsPluginEmptyState],
  } as never);

const append = (editor: Editor, definition: Record<string, unknown>) =>
  editor.Pages.getSelected()!.getMainComponent().append(definition)[0]!;

describe("empty-state rules", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  describe("what counts as an empty drop target", () => {
    it("labels an empty container with its own name", () => {
      const box = append(editor, { tagName: "div", name: "Section" });
      expect(emptyDropTargetLabel(box)).toBe("Drop into Section");
    });

    it("names an unnamed container the same way the Layers panel does", () => {
      // `getName()` derives from the tag when there is no explicit name, so the
      // canvas label and the layer row always agree.
      expect(emptyDropTargetLabel(append(editor, { tagName: "div" }))).toBe(
        "Drop into Div",
      );
      expect(emptyDropTargetLabel(append(editor, { tagName: "section" }))).toBe(
        "Drop into Section",
      );
    });

    it("goes quiet as soon as the container has a child", () => {
      const box = append(editor, { tagName: "div", name: "Section" });
      box.append({ tagName: "span" });
      expect(emptyDropTargetLabel(box)).toBeNull();
    });

    it("goes quiet for a container that only holds text content", () => {
      const box = append(editor, { tagName: "div", content: "hello" });
      expect(emptyDropTargetLabel(box)).toBeNull();
    });

    it("leaves void tags alone", () => {
      // The old `[data-gjs-type]:empty` rule stamped every one of these: they are
      // empty by definition, not by omission.
      for (const tagName of ["img", "hr", "br", "input", "svg", "iframe"]) {
        const leaf = append(editor, { tagName });
        expect(emptyDropTargetLabel(leaf), tagName).toBeNull();
      }
    });

    it("leaves form controls alone, even though they can hold markup", () => {
      // Wider than the spec's void list on purpose: these can hold *markup* but
      // not a *component*, so a drop hint is a lie. The wishes block's
      // `<textarea rows="3" class="… rounded-lg">` is the real case — it was
      // getting a hairline whose `border-radius` flattened its own corners.
      for (const tagName of ["textarea", "select", "audio", "canvas"]) {
        const control = append(editor, { tagName });
        expect(emptyDropTargetLabel(control), tagName).toBeNull();
        expect(emptyTextLabel(control), tagName).toBeNull();
      }
    });

    it("leaves a component that refuses children alone", () => {
      const leaf = append(editor, { tagName: "div", droppable: false });
      expect(emptyDropTargetLabel(leaf)).toBeNull();
    });

    it("leaves a decorative scrim alone", () => {
      // The cover block's "Background overlay": a childless `absolute inset-0`
      // div that exists only to darken the art behind it. `droppable: false` is
      // what keeps it quiet, and it is the shape that made the affordance
      // visible as a bug rather than a nuisance — the sheet used to force
      // `position: relative` onto it and drop it into normal flow.
      const scrim = append(editor, {
        tagName: "div",
        name: "Background overlay",
        droppable: false,
        attributes: { class: "absolute inset-0 bg-black/70 pointer-events-none" },
      });
      expect(emptyDropTargetLabel(scrim)).toBeNull();
    });

    it("leaves bare text nodes alone", () => {
      // A `textnode`'s `getEl()` is a DOM `Text`, not an Element — it is
      // `isConnected` and survives an existence check, but has no
      // `removeAttribute`, so anything that reached it threw rather than being
      // skipped. The plugin guards on `nodeType` too; this keeps the model-side
      // half of that honest.
      const text = append(editor, { type: "text", tagName: "p" });
      const node = text.append({ type: "textnode", content: "hi" })[0]!;
      expect(node.get("type")).toBe("textnode");
      expect(emptyDropTargetLabel(node)).toBeNull();
      expect(emptyTextLabel(node)).toBeNull();
    });

    it("honours the opt-out attribute", () => {
      const spacer = append(editor, {
        tagName: "div",
        name: "Spacer",
        attributes: { [EMPTY_OK_ATTR]: "" },
      });
      expect(emptyDropTargetLabel(spacer)).toBeNull();
    });

    it("treats a selector-string droppable as accepting children", () => {
      // `Columns` restricts a row to `.srg-layout-col` rather than saying `true`.
      // A restriction is still an invitation.
      const [row] = editor.Pages.getSelected()!
        .getMainComponent()
        .append({ type: "srg-comp-columns-1" });
      const cell = row!.components().at(0)!;

      expect(row!.get("droppable")).toBe(".srg-layout-col");
      expect(emptyDropTargetLabel(cell)).toBe("Drop into Cell");
    });

    it("gives the empty page an instruction rather than a type name", () => {
      const wrapper = editor.getWrapper()!;
      expect(emptyDropTargetLabel(wrapper)).toBe("Drag a block here to start");
    });
  });

  describe("empty text", () => {
    it("suggests writing when a text component is blank", () => {
      const text = append(editor, { type: "text", tagName: "p", content: "" });
      expect(emptyTextLabel(text)).toBe("Write something…");
    });

    it("says what a heading is instead of instructing it", () => {
      // `getName()` reports "Text" for an <h1> as much as for a <p>, so the tag is
      // the only thing that can tell them apart.
      const heading = append(editor, { type: "text", tagName: "h1", content: "" });
      expect(emptyTextLabel(heading)).toBe("Heading");
    });

    it("goes quiet once there is content", () => {
      const text = append(editor, {
        type: "text",
        tagName: "p",
        content: "Kepada Bapak/Ibu",
      });
      expect(emptyTextLabel(text)).toBeNull();
    });

    it("does not also get the container treatment", () => {
      // A text component is droppable, so without the type guard it would get a
      // dashed box stacked on top of its inline placeholder.
      const text = append(editor, { type: "text", tagName: "p", content: "" });
      expect(emptyDropTargetLabel(text)).toBeNull();
    });
  });

  /**
   * ADR 0022. `canvasCss` is concatenated into one **unlayered** `<style>` in the
   * canvas iframe, and unlayered declarations beat layered ones regardless of
   * specificity — so an affordance rule silently outranked every Tailwind utility.
   * That is how `position: relative` came to break the cover block's scrim.
   *
   * These are string assertions rather than DOM assertions because the cascade is
   * not observable in node. They are still the right guard: what regressed was the
   * *text of the stylesheet*, and each of the three declarations below is one that
   * a designer must be able to beat.
   */
  describe("the affordance never outranks the designer", () => {
    /** The declaration blocks inside `@layer utilities { … }`, as one string. */
    const layered = (): string => {
      const start = EMPTY_STATE_CSS.indexOf("@layer utilities {");
      expect(start, "@layer utilities block").toBeGreaterThan(-1);
      let depth = 0;
      for (let i = EMPTY_STATE_CSS.indexOf("{", start); i < EMPTY_STATE_CSS.length; i += 1) {
        if (EMPTY_STATE_CSS[i] === "{") depth += 1;
        if (EMPTY_STATE_CSS[i] === "}") {
          depth -= 1;
          if (depth === 0) return EMPTY_STATE_CSS.slice(start, i + 1);
        }
      }
      throw new Error("unterminated @layer utilities block");
    };

    it("restates Tailwind's layer order without inventing a layer", () => {
      // Load-bearing. A layer's position is fixed when it is *first* declared and
      // this sheet races Tailwind's, so a bespoke name would be appended last —
      // the highest priority of all — whenever Tailwind registered first.
      expect(EMPTY_STATE_CSS).toContain("@layer theme, base, components, utilities;");

      const names = [...EMPTY_STATE_CSS.matchAll(/@layer ([^;{]+)[;{]/g)]
        .flatMap((match) => match[1]!.split(","))
        .map((name) => name.trim());
      expect(new Set(names)).toEqual(
        new Set(["theme", "base", "components", "utilities"]),
      );
    });

    it("puts every layout-affecting host declaration in the layer", () => {
      // `position` is the one that broke the cover scrim; `min-height` overrode
      // `min-h-*`; `border-radius` flattened `rounded-*`. None may sit outside.
      const block = layered();
      const unlayered = EMPTY_STATE_CSS.replace(block, "");

      for (const declaration of [
        "position: relative",
        "min-height: 56px",
        "min-width: 64px",
        "border-radius",
      ]) {
        expect(block, declaration).toContain(declaration);
        expect(unlayered, declaration).not.toContain(declaration);
      }
    });

    it("strips those declarations to zero specificity", () => {
      // A utility sits at (0,1,0). Same layer, so specificity decides — and only
      // `:where()` can put an attribute selector below a class.
      for (const line of layered().split("\n")) {
        if (!line.includes("{") || line.includes("@layer")) continue;
        expect(line.trim(), line).toMatch(/^:where\(/);
      }
    });

    it("keeps the paint-only rules unlayered so they cannot be hidden", () => {
      // `outline` costs no layout, and an `outline-none` utility must not be able
      // to switch the affordance off. Same territory as GrapesJS's own
      // `.gjs-selected { outline: … !important }`.
      expect(layered()).not.toContain("outline");
      expect(EMPTY_STATE_CSS).toContain(`[${EMPTY_ATTR}] {\n  outline:`);
    });

    it("lets a designer opt an empty image out of the media placeholder", () => {
      // The Lottie poster is deliberately a bare `<img>` with no `src`, and
      // layering cannot save it: `[data-srg-lottie-poster]` sets width/height, so
      // nothing competes with `min-width`. The escape hatch has to be in the
      // selector itself.
      for (const rule of EMPTY_STATE_CSS.split("}")) {
        if (!rule.includes("img:not([src])") && !rule.includes('img[src=""]')) continue;
        expect(rule, rule.trim()).toContain(`:not([${EMPTY_OK_ATTR}])`);
      }
    });
  });

  describe("nothing reaches the published page", () => {
    /**
     * The regression that actually matters. Every write in the plugin goes through
     * `getEl().setAttribute` precisely so the model never learns about it — if
     * anyone "simplifies" that to `addAttributes`, these two fail.
     */
    const buildDocument = (target: Editor) => {
      const [row] = target.Pages.getSelected()!
        .getMainComponent()
        .append({ type: "srg-comp-columns-1" });
      row!.components().at(0)!.append({ type: "text", content: "hi" });
      append(target, { tagName: "div", name: "Section" });
      append(target, { type: "text", tagName: "p", content: "" });
      return row!;
    };

    it("keeps the attributes out of the rendered HTML", () => {
      buildDocument(editor);
      const html = editor.getHtml();

      for (const attribute of [EMPTY_ATTR, COLLAPSED_ATTR, EMPTY_TEXT_ATTR]) {
        expect(html, attribute).not.toContain(attribute);
      }
      // Sanity: the document really did render.
      expect(html).toContain("hi");
    });

    it("keeps the attributes out of the saved project JSON", () => {
      buildDocument(editor);
      const saved = JSON.stringify(editor.getProjectData());

      for (const attribute of [EMPTY_ATTR, COLLAPSED_ATTR, EMPTY_TEXT_ATTR]) {
        expect(saved, attribute).not.toContain(attribute);
      }
    });

    it("keeps the stylesheet out of the headless render options", () => {
      // `canvasCss` is where the empty-state CSS is mounted; the headless subset
      // must not carry it, or a published page would inherit a 56px min-height on
      // every empty box.
      expect("canvasCss" in HEADLESS_RENDER_OPTIONS).toBe(false);
      expect(EMPTY_STATE_CSS).toContain(EMPTY_ATTR);
    });
  });

  it("adds no component types, so it cannot change what a document renders", () => {
    // This is what makes `environments: ["editor"]` safe here, unlike the block
    // plugins where omitting `production` silently changes published output.
    const withPlugin = headless();
    const without = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      plugins: [GjsPluginColumns],
    } as never);

    const build = (target: Editor) => {
      const [row] = target.Pages.getSelected()!
        .getMainComponent()
        .append({ type: "srg-comp-columns-1", columns: 3 });
      (row as Component).components().at(0)!.append({
        type: "text",
        content: "hi",
      });
      return target.getHtml();
    };

    expect(build(withPlugin)).toBe(build(without));
  });
});
