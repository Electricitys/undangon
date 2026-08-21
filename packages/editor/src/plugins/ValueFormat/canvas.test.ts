import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginValueFormat } from "./grapesjs-plugin";
import GjsDataSourcePlugin from "../DataSources/grapesjs-plugin";

/**
 * The **canvas** half — what a designer sees while authoring.
 *
 * ## Why this drives the view method directly instead of rendering a canvas
 *
 * `render/date-format.test.ts` covers the model override, which is the only one a
 * headless render exercises — `headless: true` builds no views. The canvas half is
 * `ComponentView.updateContent`, and it needs its own test, because a format
 * visible in the editor but absent from the page (or the reverse) is worse than
 * neither: the designer would watch it work and ship the bug.
 *
 * A canvas DOM assertion was tried in jsdom first and does not work — the frame is
 * a real iframe that never finishes loading there, so `getEl()` yields nothing to
 * read. Nothing else in this package asserts canvas DOM either; that is what
 * `apps/web/tests/e2e/` is for.
 *
 * So this calls `updateContent` on the registered type's view prototype with a
 * two-property stand-in for `this`. It is the whole contract the method has —
 * `this.model` and `this.getChildrenContainer()` — so the test is narrow rather
 * than shallow, and it runs in `node` alongside the rest of the suite.
 */

const FORMAT = { kind: "date", pattern: "dddd, D MMMM YYYY", locale: "id" };

const editorWith = (plugins: unknown[]): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    // See `plugins/Box/box.test.ts`: with no `styleManager` config a selection
    // sends `PropertyNumber.parseValue` after config a headless editor never built.
    styleManager: { custom: true, sectors: [] },
    plugins,
    projectData: {
      dataSources: [
        {
          id: "content",
          records: [{ id: "values", eventDate: "2027-01-17T19:30" }],
          schema: {
            eventDate: { type: "date", control: "datetime", label: "Event date" },
          },
        },
      ],
      pages: [{ frames: [{ component: { type: "wrapper" } }] }],
    },
  } as never);

const appendBound = (editor: Editor, extra: Record<string, unknown> = {}) =>
  (
    editor.Pages.getSelected()!
      .getMainComponent()
      .append({
        tagName: "p",
        type: "text",
        // No children, not editable — the invariant a bound text node holds, or
        // `__innerHTML` stops returning `content` (`content-fields.md` §Text).
        editable: false,
        content: {
          type: "data-variable",
          path: "content.values.eventDate",
          defaultValue: "",
          ...extra,
        },
      } as never) as Component[]
  )[0]!;

/**
 * Run the registered view's `updateContent` and report what it wrote.
 *
 * The container is a bare `{ innerHTML }` rather than a real element, which is the
 * point: the method's entire job is to compute a string and assign it, and a DOM
 * would only add a parser between the assertion and the behaviour.
 */
const painted = (editor: Editor, component: Component): string => {
  const container = { innerHTML: "" };
  const updateContent = editor.Components.getType("text")!.view!.prototype
    .updateContent as (this: unknown) => void;

  updateContent.call({
    model: component,
    getChildrenContainer: () => container,
  });

  return container.innerHTML;
};

describe("the canvas", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
  });

  it("paints the formatted date, not the stored string", () => {
    expect(painted(editor, appendBound(editor, { srgFormat: FORMAT }))).toBe(
      "Minggu, 17 Januari 2027",
    );
  });

  it("follows the customer's answer as it changes", () => {
    // Sample mode's whole promise: type a date and watch the design fill in. The
    // live write channel ([ADR 0033]) sets the record and fires no `data` event,
    // so this also pins that the format survives a `notify: false` write.
    const bound = appendBound(editor, { srgFormat: FORMAT });
    editor.DataSources.get("content")!
      .getRecord("values")!
      .set({ eventDate: "2026-11-14" } as never);

    expect(painted(editor, bound)).toBe("Sabtu, 14 November 2026");
  });

  it("leaves an unformatted binding showing the raw value", () => {
    expect(painted(editor, appendBound(editor))).toBe("2027-01-17T19:30");
  });

  it("leaves ordinary unbound text completely alone", () => {
    // The stock path, which nearly every text component in the product takes.
    const [plain] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({ tagName: "h1", type: "text", content: "Ayu &amp; Budi" } as never) as Component[];

    expect(painted(editor, plain!)).toBe("Ayu &amp; Budi");
  });

  it("writes nothing for a component with children, formatted or not", () => {
    // The base does the same. A concatenation of child markup is not a date, and
    // the children render themselves.
    const [parent] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({
        tagName: "div",
        type: "text",
        components: [{ type: "textnode", content: "Ayu" }],
      } as never) as Component[];

    expect(painted(editor, parent!)).toBe("");
  });

  it("agrees with what the page will publish", () => {
    // The claim that makes this WYSIWYG: one component, both seams, one string.
    const bound = appendBound(editor, { srgFormat: FORMAT });

    expect(painted(editor, bound)).toBe(bound.getInnerHTML());
  });
});

describe("repainting when only the format changes", () => {
  /**
   * ⚠️ **The bug this file existed for and still missed.**
   *
   * Every test above calls `updateContent` by hand, so all of them prove the
   * *painting* and none of them prove the canvas is ever **told** to paint. It is
   * not: `ComponentView` repaints text on `renderChildren` and on
   * `change:content`, and a format change writes a resolver whose resolved value
   * is byte-identical to the one already there — same date, different rendering.
   * Backbone emits nothing for an unchanged value, so `change:content` fired
   * **zero** times and the canvas kept the old text while the model and the
   * published page were both already right. Picking a format looked inert.
   *
   * These tests drive the real signal instead of the paint function, which is the
   * only way the gap was visible.
   */
  const bindFormatted = (
    editor: Editor,
    component: Component,
    format: unknown,
  ) => {
    // Exactly what `use-content-binding`'s `setFormat` does.
    component.components().reset([] as never);
    component.set({
      content: {
        type: "data-variable",
        path: "content.values.eventDate",
        defaultValue: "",
        ...(format ? { srgFormat: format } : {}),
      },
      editable: false,
    } as never);
  };

  it("fires no change:content, which is why a repaint has to be arranged", () => {
    // The measurement, kept as a test: if a GrapesJS bump ever *did* start firing
    // it, this fails and the extra listener becomes removable.
    const editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
    const bound = appendBound(editor);

    let contentChanges = 0;
    bound.on("change:content", () => {
      contentChanges += 1;
    });
    bindFormatted(editor, bound, FORMAT);

    expect(contentChanges).toBe(0);
  });

  /**
   * Stands in for the mounted view, which headless does not build. `updateContent`
   * is taken from the **registered type**, so this exercises the real override
   * rather than a hand-written stand-in of it.
   */
  const attachView = (editor: Editor, component: Component, initial: string) => {
    const container = { innerHTML: initial };
    const updateContent = editor.Components.getType("text")!.view!.prototype
      .updateContent as (this: unknown) => void;
    const view = {
      model: component,
      getChildrenContainer: () => container,
      updateContent: () => updateContent.call(view),
    };
    (component as unknown as { getCurrentView: () => unknown }).getCurrentView =
      () => view;
    return container;
  };

  it("repaints on the signal that does fire", () => {
    // `__data_values` holds the resolvers, so it changes on exactly the events
    // that matter — a format picked or cleared, and an undo of either.
    const editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
    const bound = appendBound(editor);
    const container = attachView(editor, bound, "2027-01-17T19:30");

    bindFormatted(editor, bound, FORMAT);

    expect(container.innerHTML).toBe("Minggu, 17 Januari 2027");
  });

  it("repaints back to the raw value when the format is cleared", () => {
    /**
     * ⚠️ The other direction, and it is why the listener is gated on having a
     * *binding* rather than on having a *format*. Guarding on the format would
     * repaint when one is applied and stay silent when one is removed — so **Show
     * the stored value** would look inert in exactly the way this listener exists
     * to fix, and the two directions would disagree.
     */
    const editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
    const bound = appendBound(editor, { srgFormat: FORMAT });
    const container = attachView(editor, bound, "Minggu, 17 Januari 2027");

    bindFormatted(editor, bound, null);

    expect(container.innerHTML).toBe("2027-01-17T19:30");
  });

  it("repaints when the pattern changes from one format to another", () => {
    // Neither the value nor the presence of a format changes here — only the
    // pattern. The most likely thing a designer actually does.
    const editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
    const bound = appendBound(editor, { srgFormat: FORMAT });
    const container = attachView(editor, bound, "Minggu, 17 Januari 2027");

    bindFormatted(editor, bound, { kind: "date", pattern: "DD", locale: "id" });

    expect(container.innerHTML).toBe("17");
  });

  it("leaves a component with no binding alone", () => {
    // The guard's other job: this listener must not fire for every image, style
    // or attribute resolver in the document.
    const editor = editorWith([GjsPluginValueFormat, GjsDataSourcePlugin]);
    const [plain] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({ tagName: "h1", type: "text", content: "Ayu" } as never) as Component[];
    const container = attachView(editor, plain!, "untouched");

    plain!.set({ title: "something else" } as never);

    expect(container.innerHTML).toBe("untouched");
  });
});

describe("plugin order", () => {
  /**
   * ⚠️ Both this plugin and `plugins/DataSources` call `addType("text", …)`, and
   * `ComponentManager.addType` runs `viewToExt.extend(...)` and then
   * `compType.view = methods.view` **even when `view` is omitted** — so the view
   * reference moves out from under whoever registered first. It is safe only
   * because `extend` subclasses rather than replaces, which means the second
   * plugin inherits the first one's methods.
   *
   * That is a library implementation detail holding up a user-visible feature, in
   * a codebase where the plugin list is edited by hand. Both orders are asserted
   * so a reshuffle cannot quietly stop dates formatting.
   */
  const orders = [
    ["ValueFormat first", [GjsPluginValueFormat, GjsDataSourcePlugin]],
    ["DataSources first", [GjsDataSourcePlugin, GjsPluginValueFormat]],
  ] as const;

  orders.forEach(([label, plugins]) => {
    it(`formats with ${label}`, () => {
      const editor = editorWith([...plugins]);

      expect(painted(editor, appendBound(editor, { srgFormat: FORMAT }))).toBe(
        "Minggu, 17 Januari 2027",
      );
    });

    it(`keeps the content trait with ${label}`, () => {
      // The other half of the same merge: if `addType` clobbered instead of
      // subclassing, this trait — and with it the entire bind button — would go.
      const editor = editorWith([...plugins]);

      expect(appendBound(editor).getTrait("content")).toBeTruthy();
    });
  });
});
