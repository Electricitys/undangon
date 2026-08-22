import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { EDITOR_DEVICES } from "../../../constants/devices";
import { getDeviceMedias } from "../../../../../helper/device-medias";
import { boundStyleAttr } from "../../../../../render/bound-styles";

/**
 * What a bound **style declaration** does, asserted through GrapesJS rather than
 * through the React hook that drives it.
 *
 * `useStyleDataBinding` is three lines of state around two facts, and both are
 * library behaviour that nothing here controls:
 *
 * 1. the resolver is recorded on the **`CssRule`**, not on the component —
 *    `avoidInlineStyle` is on, so `setStyle` delegates to `cc.setIdRule` and the
 *    component's own style watcher is destroyed;
 * 2. therefore the rule you read has to be the rule the write went to, which means
 *    the **selected device's** media and the current state.
 *
 * Fact 2 is what the hook got wrong: `Component._getStyleRule()` takes neither, so a
 * binding made on Tablet was invisible and the button never lit. These are the first
 * tests this path has had.
 */

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    mediaCondition: "min-width",
    deviceManager: { devices: EDITOR_DEVICES },
    dataSources: [
      { id: "content", records: [{ id: "values", primaryColour: "#8a9a5b" }] },
    ],
    // Through `projectData`, not the bare `pages` option: that is what a real load
    // goes through, and the frame's components are not built from `pages` alone.
    projectData: {
      dataSources: [
        { id: "content", records: [{ id: "values", primaryColour: "#8a9a5b" }] },
      ],
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [{ tagName: "div" }],
              },
            },
          ],
        },
      ],
    },
  } as never);

const target = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent().components().at(0)!;

const resolver = {
  type: "data-variable",
  path: "content.values.primaryColour",
  defaultValue: "",
};

/** The rule the panel is editing: this component, this device, this state. */
const ruleFor = (editor: Editor) =>
  editor.Css.getIdRule(target(editor).getId(), {
    mediaText:
      getDeviceMedias(editor).find(
        (media) =>
          media.widthMedia ===
          (editor.Devices.getSelected()?.getWidthMedia() || ""),
      )?.mediaText ?? "",
    state: editor.Selectors.getState() || "",
  });

const boundValue = (editor: Editor, property: string) => {
  const values = ruleFor(editor)?.get("__data_values") as
    | { style?: Record<string, unknown> }
    | undefined;
  return values?.style?.[property];
};

describe("a data-variable on a style declaration", () => {
  it("records the resolver on the rule, and resolves the value", () => {
    const editor = headless();
    target(editor).addStyle({ color: resolver });

    expect(boundValue(editor, "color")).toMatchObject({
      type: "data-variable",
      path: "content.values.primaryColour",
    });
    expect(editor.getCss({ keepUnusedStyles: true })).toContain("#8a9a5b");
  });

  it("re-resolves when the record changes, which is the point of binding it", () => {
    const editor = headless();
    target(editor).addStyle({ color: resolver });

    editor.DataSources.get("content")!
      .getRecord("values")!
      .set("primaryColour", "#c9a227");

    expect(editor.getCss({ keepUnusedStyles: true })).toContain("#c9a227");
  });

  /**
   * ⚠️ The breakpoint fault. Binding on Tablet writes into that device's rule, and
   * the base rule knows nothing about it — so a hook reading the base rule reports
   * "not bound" while the canvas is painted from a binding.
   */
  it("lives on the device's own rule, not the base one", () => {
    const editor = headless();
    editor.setDevice("tablet");
    target(editor).addStyle({ color: resolver });

    expect(boundValue(editor, "color")).toBeTruthy();

    editor.setDevice("mobile");
    expect(boundValue(editor, "color")).toBeUndefined();

    editor.setDevice("tablet");
    expect(boundValue(editor, "color")).toBeTruthy();
  });

  /**
   * ⚠️ Clearing has to go through the style, not through `__data_values`.
   *
   * `clearBinding` used to `delete` the key out of `rule.attributes.__data_values`
   * directly — behind Backbone's back, with the declaration left in place. The
   * resolver stayed subscribed and re-applied on the next record change. Writing the
   * declaration empty is what makes `processStyles` drop the listener.
   */
  it("unbinds when the declaration is written empty, and stays unbound", () => {
    const editor = headless();
    target(editor).addStyle({ color: resolver });
    expect(boundValue(editor, "color")).toBeTruthy();

    target(editor).addStyle({ color: "" });
    expect(boundValue(editor, "color")).toBeFalsy();

    // The test the old implementation would fail: a later record change must not
    // bring the binding back.
    editor.DataSources.get("content")!
      .getRecord("values")!
      .set("primaryColour", "#7d5a5a");

    expect(boundValue(editor, "color")).toBeFalsy();
    expect(editor.getCss({ keepUnusedStyles: true })).not.toContain("#7d5a5a");
  });

  /**
   * ⚠️ The two channels must not overlap, and the tier is what chooses.
   *
   * A **root** binding writes the rule: per breakpoint, per state, out of the markup.
   * A **repeat column** cannot — a `CssRule` has no `collectionsStateMap` and every
   * row shares the template's id — so it writes a `data-srg-style-*` attribute
   * instead ([ADR 0038]). `useStyleDataBinding` reads both, rule first; these pin
   * that each write lands in exactly one place.
   */
  it("writes a root binding to the rule and not to an attribute", () => {
    const editor = headless();
    target(editor).addStyle({ color: resolver });

    expect(boundValue(editor, "color")).toBeTruthy();
    expect(
      target(editor).getAttributes()[boundStyleAttr("color")],
    ).toBeUndefined();
  });

  it("writes a column binding to the attribute and not to the rule", () => {
    const editor = headless();
    const column = {
      type: "data-variable",
      collectionId: "dresscode",
      variableType: "currentItem",
      path: "colour",
      defaultValue: "",
    };

    target(editor).addAttributes({
      [boundStyleAttr("background-color")]: column,
    } as never);

    expect(boundValue(editor, "background-color")).toBeUndefined();
    // Read from the resolver bag, not `getAttributes()`: the latter holds the
    // resolved string once a record answers.
    const resolvers = (
      target(editor) as unknown as {
        dataResolverWatchers: {
          getValueOrResolver: (k: string) => Record<string, unknown>;
        };
      }
    ).dataResolverWatchers.getValueOrResolver("attributes");

    expect(resolvers[boundStyleAttr("background-color")]).toMatchObject({
      collectionId: "dresscode",
      variableType: "currentItem",
      path: "colour",
    });
  });

  it("clears a column binding by removing the attribute, leaving no rule behind", () => {
    const editor = headless();
    const attribute = boundStyleAttr("background-color");

    target(editor).addAttributes({
      [attribute]: {
        type: "data-variable",
        collectionId: "dresscode",
        variableType: "currentItem",
        path: "colour",
      },
    } as never);
    target(editor).removeAttributes(attribute);

    expect(target(editor).getAttributes()[attribute]).toBeUndefined();
    expect(boundValue(editor, "background-color")).toBeUndefined();
    expect(editor.getCss({ keepUnusedStyles: true })).not.toContain(
      "background-color",
    );
  });
});
