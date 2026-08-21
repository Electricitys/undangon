// @vitest-environment jsdom
import "../../../../../test/dom";

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import grapesjs, {
  type Component,
  type Editor,
  type Property,
  type PropertySlider,
} from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../../constants/default-options";
import { DEFAULT_DEVICE_ID, EDITOR_DEVICES } from "../../../constants/devices";
import { DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG } from "../../../constants/default-undangon-style-manager-config";
import type { BaseFieldProps } from "../../../../../types/base-field";
import FieldValue from "./field-value";
import FieldSlider from "./field-slider";

/**
 * The value field as a designer meets it.
 *
 * **jsdom, and that is not a preference.** `PropertyNumber.parseValue` reaches
 * through `this.input`, which `initialize` only builds `if (hasWin())` — so a
 * *headless* editor cannot parse a numeric value at all, and the clear bug this
 * file exists to pin is invisible there. `breakpoint-styles.test.ts` records the
 * same limitation from the other side.
 *
 * GrapesJS itself still runs headless; only the DOM around it is jsdom. See
 * `test/dom.ts` for why the rest of the suite must stay on `node`.
 */
const sectors = DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG.sectors as unknown[];

const editorWith = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    deviceManager: { default: DEFAULT_DEVICE_ID, devices: EDITOR_DEVICES },
    styleManager: { custom: true, sectors },
  } as never);

/**
 * A component selected **into the Style Manager**, with its properties populated.
 *
 * `editor.select` alone is not enough: the panel's read-back runs through
 * `StyleManager.__upProps`, which is wired to a `debounce(…, 0)`, so a synchronous
 * test sees empty properties. `Styles.select` calls it directly — which is what
 * `select()` does internally anyway, so this forces the same state the panel
 * reaches a tick later rather than faking one.
 */
const setup = (style?: Record<string, string>) => {
  const editor = editorWith();
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [box] = wrapper.append({ tagName: "div" }) as Component[];
  const component = box!;
  if (style) component.addStyle(style);
  editor.select(component);
  editor.Styles.select(component as never);
  return { editor, component };
};

/** The declaration as it stands on the rule. */
const declared = (component: Component, name: string) =>
  (component.getStyle() as Record<string, unknown>)[name];

/**
 * By property **name**, walking the sectors.
 *
 * `Styles.getProperty(sectorId, name)` wants the sector's generated id, not the
 * "General" label the config gives it. Walking is what `breakpoint-styles.test.ts`
 * does for the same reason, and `getSectors` hands back a Backbone collection
 * rather than an array.
 */
const propertyNamed = (editor: Editor, name: string): Property => {
  const found = [...editor.Styles.getSectors()]
    .flatMap((sector) => sector.getProperties())
    .find((prop) => prop.getName() === name);
  if (!found) throw new Error(`No property ${name}`);
  return found as Property;
};

const propsFor = (prop: Property, over: Partial<BaseFieldProps> = {}) => {
  const full = String(prop.getFullValue() ?? "");
  return {
    prop,
    value: full,
    localValue: full,
    defValue: prop.getDefaultValue(),
    onChange: () => {},
    handleChange: () => {},
    ownValue: prop.hasValue({ noParent: true }) ? full : "",
    inheritedValue: prop.hasValueParent() ? full : "",
    ...over,
  } satisfies BaseFieldProps;
};

const renderField = (prop: Property, over: Partial<BaseFieldProps> = {}) =>
  render(<FieldValue {...propsFor(prop, over)} />);

const input = () => screen.getByRole("textbox") as HTMLInputElement;

afterEach(cleanup);

describe("the value field", () => {
  it("shows the value it was given, with its unit", () => {
    const { editor } = setup({ top: "24px" });

    const prop = propertyNamed(editor, "top");
    renderField(prop);

    expect(input().value).toBe("24px");
  });

  /**
   * ⚠️ **The reported bug.** Emptying the box must remove the declaration and
   * stay empty. It used to call `prop.setValue("")`, which is `@private`, skips
   * `_up`, and never reaches `__getClearProps()`.
   */
  it("clears the property when emptied, and stays empty", () => {
    const { editor, component } = setup({ top: "24px" });

    const prop = propertyNamed(editor, "top");
    const { rerender } = renderField(prop);

    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.blur(input());

    expect(prop.hasValue({ noParent: true })).toBe(false);
    expect(declared(component, "top")).toBeUndefined();

    // And re-rendering from the property does not put it back.
    rerender(<FieldValue {...propsFor(prop)} />);
    expect(input().value).toBe("");
  });

  /**
   * The other half of the same bug: an inherited value belongs in the
   * placeholder, so an empty box means "not set *here*" rather than "not set".
   */
  it("shows an inherited value as a placeholder, not as text", () => {
    const { editor } = setup();
    const prop = propertyNamed(editor, "top");

    renderField(prop, { ownValue: "", inheritedValue: "16px" });

    expect(input().value).toBe("");
    expect(input().placeholder).toBe("16px");
  });

  it("commits a typed value on Enter", () => {
    const { editor, component } = setup();
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "32px" } });
    fireEvent.keyDown(input(), { key: "Enter" });

    expect(declared(component, "top")).toBe("32px");
  });

  it("reverts the draft on Escape", () => {
    const { editor, component } = setup({ top: "24px" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "999px" } });
    fireEvent.keyDown(input(), { key: "Escape" });

    expect(input().value).toBe("24px");
    expect(declared(component, "top")).toBe("24px");
  });

  it("steps with the arrow keys, and by ten with Shift", () => {
    const { editor, component } = setup({ top: "10px" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);
    const style = () => declared(component, "top");

    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(style()).toBe("11px");

    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(style()).toBe("10px");

    fireEvent.keyDown(input(), { key: "ArrowUp", shiftKey: true });
    expect(style()).toBe("20px");
  });

  /** The unit is part of the value, so stepping must not silently change it. */
  it("keeps the unit when stepping", () => {
    const { editor, component } = setup({ top: "50%" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.keyDown(input(), { key: "ArrowUp" });
    expect(declared(component, "top")).toBe("51%");
  });

  it("evaluates an expression on commit", () => {
    const { editor, component } = setup({ top: "10px" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "100/2" } });
    fireEvent.blur(input());

    expect(declared(component, "top")).toBe("50px");
  });

  it("adjusts rather than replaces for a relative value", () => {
    const { editor, component } = setup({ top: "10px" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "+8" } });
    fireEvent.blur(input());

    expect(declared(component, "top")).toBe("18px");
  });

  /**
   * `auto` is in `top`'s `fixedValues`, so it must round-trip. This is the case
   * that made keywords worth handling explicitly: a value not in that list is
   * coerced to `''` by GrapesJS, which *deletes the declaration*.
   */
  it("keeps a keyword the property lists", () => {
    const { editor, component } = setup();
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "auto" } });
    fireEvent.blur(input());

    expect(declared(component, "top")).toBe("auto");
  });

  /** Not scrubbable, so an arrow key must not turn it into a number. */
  it("refuses to step a keyword", () => {
    const { editor, component } = setup({ top: "auto" });
    const prop = propertyNamed(editor, "top");
    renderField(prop, { ownValue: "auto", inheritedValue: "", defValue: "" });

    fireEvent.keyDown(input(), { key: "ArrowUp" });

    expect(declared(component, "top")).toBe("auto");
    expect(screen.getByRole("presentation").getAttribute("data-scrub")).toBe(
      "false",
    );
  });

  /**
   * ⚠️ The breakpoint half of the reported bug, and the reason it read as "it went
   * back to the last saved value".
   *
   * Clearing at Mobile must remove the Mobile declaration and **leave Tablet's
   * alone**. GrapesJS then refills the *property* from Tablet — that is correct,
   * it is what the element renders — but it must land in the placeholder, not in
   * the input's text, or the box looks unchanged and the designer clears again.
   */
  it("clears only the breakpoint being edited", () => {
    const { editor, component } = setup({ top: "10px" });
    editor.setDevice("tablet");
    component.addStyle({ top: "40px" });
    editor.Styles.select(component as never);

    // Back to the phone, where the base rule lives.
    editor.setDevice("mobile");
    editor.Styles.select(component as never);
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    fireEvent.change(input(), { target: { value: "" } });
    fireEvent.blur(input());

    const tablet = editor.Css.getIdRule(component.getId(), {
      mediaText: "(min-width: 768px)",
    });
    expect((tablet?.getStyle() as Record<string, unknown>)?.top).toBe("40px");

    const base = editor.Css.getIdRule(component.getId(), { mediaText: "" });
    expect((base?.getStyle() as Record<string, unknown>)?.top).toBeUndefined();
  });

  it("offers the scrub handle when the value is a number", () => {
    const { editor } = setup({ top: "10px" });
    const prop = propertyNamed(editor, "top");
    renderField(prop);

    expect(screen.getByRole("presentation").getAttribute("data-scrub")).toBe(
      "true",
    );
  });
});

/**
 * The slider, which `opacity` is the only property to reach.
 *
 * Same harness, because the interesting cases are about the *value* it is handed
 * rather than the widget — and duplicating the Style-Manager setup to assert two
 * numbers would be worse than sharing it.
 */
describe("the slider", () => {
  const renderSlider = (prop: Property, over: Partial<BaseFieldProps> = {}) => {
    // `FieldSlider` is typed for `PropertySlider`; the shared props are typed for
    // the base `Property`, so the narrowing goes on the prop rather than on the
    // whole object — `as never` on the spread is not a spreadable type.
    const props = propsFor(prop, over);
    return render(
      <FieldSlider {...props} prop={props.prop as PropertySlider} />,
    );
  };

  const thumb = () => screen.getByRole("slider");

  /**
   * An untouched `opacity` is not zero. Rendering it at the far left reads as
   * "this element is invisible" when nothing has been set at all.
   */
  it("sits at the default when nothing is set", () => {
    const { editor } = setup();
    const prop = propertyNamed(editor, "opacity");

    renderSlider(prop, { ownValue: "", inheritedValue: "" });

    expect(thumb().getAttribute("aria-valuenow")).toBe(prop.getDefaultValue());
  });

  it("sits at the value that is set", () => {
    const { editor } = setup({ opacity: "0.5" });
    const prop = propertyNamed(editor, "opacity");

    renderSlider(prop);

    expect(thumb().getAttribute("aria-valuenow")).toBe("0.5");
  });

  /**
   * `parseFloat("inherit")` is `NaN`, which used to render at 0 — so the first
   * nudge silently replaced the keyword. There is no honest slider position for a
   * keyword, so it falls back to the default and the value field owns that case.
   */
  it("falls back to the default for a keyword", () => {
    const { editor } = setup();
    const prop = propertyNamed(editor, "opacity");

    renderSlider(prop, { ownValue: "inherit", inheritedValue: "" });

    expect(thumb().getAttribute("aria-valuenow")).toBe(prop.getDefaultValue());
  });
});
