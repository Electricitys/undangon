// @vitest-environment jsdom
import "../../../../../test/dom";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import FieldDataBound from "./field-data-bound";
import type { ValueFormatSpec } from "../../../../../datetime/format-naive";

/**
 * The row a bound trait shows, and the format picker on it.
 *
 * jsdom, following `field-value.test.tsx`. This component takes every input as a
 * prop and touches no editor context, which is deliberate — `trait-property-field`
 * owns the hook and this owns the interaction, so the interaction is testable
 * without standing up an editor at all.
 *
 * What is worth asserting here is not that a dropdown opens. It is the three
 * decisions that make the picker usable rather than merely present: it previews
 * the **real value**, it hides time formats on a field that has no clock, and it
 * offers a way back to the raw string.
 */

const LONG = "dddd, D MMMM YYYY";

const setup = (props: Partial<Parameters<typeof FieldDataBound>[0]> = {}) => {
  const onFormatChange = vi.fn();
  render(
    <FieldDataBound
      path="content.values.eventDate"
      onClear={() => {}}
      control="datetime"
      onFormatChange={onFormatChange}
      previewValue={() => "2027-01-17T19:30"}
      {...props}
    />,
  );
  return { onFormatChange };
};

/**
 * Radix's `DropdownMenuTrigger` opens on **pointerdown**, not click — a plain
 * `fireEvent.click` renders no items and the assertions fail on an empty menu
 * rather than on the behaviour. `layer-menu.test.tsx` sidesteps this by using
 * `fireEvent.contextMenu` on a context menu; a dropdown needs this.
 */
const openPicker = () => {
  fireEvent.pointerDown(
    screen.getByTitle(/Showing/),
    new MouseEvent("pointerdown", { bubbles: true, button: 0 }) as never,
  );
};

afterEach(cleanup);

describe("a bound trait's row", () => {
  it("shows the path, read-only", () => {
    setup();
    const input = screen.getByDisplayValue("content.values.eventDate");

    // Typing here would replace the resolver with a plain string and unbind.
    expect(input.hasAttribute("readonly")).toBe(true);
  });

  it("offers no format for a field that is not a date", () => {
    setup({ control: "text" });

    expect(screen.queryByTitle(/Showing/)).toBeNull();
  });

  it("offers no format for a binding that cannot hold one", () => {
    /**
     * ⚠️ `setFormat` refuses any trait but `content`, and the caller used to pass
     * it unconditionally — so binding an image's `src` to a date field drew a full
     * picker, previews and all, whose every click was silently inert. The gate is
     * now `isFormattable ? setFormat : undefined` at the call site, which is what
     * this asserts from the component's side.
     */
    setup({ control: "datetime", onFormatChange: undefined });

    expect(screen.queryByTitle(/Showing/)).toBeNull();
  });

  it("offers no format when nothing can receive one", () => {
    // `setFormat` refuses anything but a `content` binding, so the trait manager
    // passes no handler — the control must not appear rather than appear inert.
    setup({ onFormatChange: undefined });

    expect(screen.queryByTitle(/Showing/)).toBeNull();
  });
});

describe("the format picker", () => {
  it("previews every choice with the real bound value", () => {
    // The reason presets exist at all: a designer recognises the answer rather
    // than recalling that `DD` is a zero-padded day.
    setup();
    openPicker();

    expect(screen.getByText("Minggu, 17 Januari 2027")).toBeTruthy();
    expect(screen.getByText("17.01.2027")).toBeTruthy();
    expect(screen.getByText("19.30")).toBeTruthy();
  });

  it("writes the pattern the designer picked", () => {
    const { onFormatChange } = setup();
    openPicker();
    fireEvent.click(screen.getByText("Minggu, 17 Januari 2027"));

    expect(onFormatChange).toHaveBeenCalledWith({
      kind: "date",
      pattern: LONG,
      locale: "id",
    });
  });

  it("hides time formats on a date-only field", () => {
    // They would print `00.00` on every row, and a choice that is always midnight
    // is worse than no choice.
    setup({ control: "date", previewValue: () => "2027-01-17" });
    openPicker();

    expect(screen.queryByText("19.30")).toBeNull();
    expect(screen.queryByText(/HH\.mm/)).toBeNull();
    expect(screen.getByText("Minggu, 17 Januari 2027")).toBeTruthy();
  });

  it("shows the current format on the trigger, not a generic label", () => {
    setup({ format: { kind: "date", pattern: "DD", locale: "id" } });

    expect(screen.getByTitle("Showing as: DD")).toBeTruthy();
    expect(screen.getByText("17")).toBeTruthy();
  });

  it("offers a way back to the stored value", () => {
    const format: ValueFormatSpec = { kind: "date", pattern: LONG, locale: "id" };
    const { onFormatChange } = setup({ format });
    openPicker();
    fireEvent.click(screen.getByText("Show the stored value"));

    expect(onFormatChange).toHaveBeenCalledWith(null);
  });

  it("does not offer that when there is nothing to undo", () => {
    setup();
    openPicker();

    expect(screen.queryByText("Show the stored value")).toBeNull();
  });

  it("says so when the field is empty rather than previewing nothing", () => {
    setup({ previewValue: () => "" });
    openPicker();

    expect(screen.getByText("Fill the field in to preview these")).toBeTruthy();
  });

  describe("the custom pattern", () => {
    const openCustom = () => {
      openPicker();
      fireEvent.click(screen.getByText("Custom…"));
      return screen.getByPlaceholderText(LONG);
    };

    it("commits on Enter", () => {
      const { onFormatChange } = setup();
      const input = openCustom();

      fireEvent.change(input, { target: { value: "[Tanggal] D/M" } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(onFormatChange).toHaveBeenCalledWith({
        kind: "date",
        pattern: "[Tanggal] D/M",
        locale: "id",
      });
    });

    it("commits on blur, never per keystroke", () => {
      // The cadence every other bound input uses ([ADR 0033]); here it also stops
      // a half-typed pattern reaching the document.
      const { onFormatChange } = setup();
      const input = openCustom();

      fireEvent.change(input, { target: { value: "MMM" } });
      expect(onFormatChange).not.toHaveBeenCalled();

      fireEvent.blur(input);
      expect(onFormatChange).toHaveBeenCalledWith({
        kind: "date",
        pattern: "MMM",
        locale: "id",
      });
    });

    it("treats an emptied box as clearing the format", () => {
      const { onFormatChange } = setup({
        format: { kind: "date", pattern: LONG, locale: "id" },
      });
      const input = openCustom();

      fireEvent.change(input, { target: { value: "  " } });
      fireEvent.blur(input);

      expect(onFormatChange).toHaveBeenCalledWith(null);
    });

    it("abandons the edit on Escape", () => {
      const { onFormatChange } = setup();
      const input = openCustom();

      fireEvent.change(input, { target: { value: "YYYY" } });
      fireEvent.keyDown(input, { key: "Escape" });

      expect(onFormatChange).not.toHaveBeenCalled();
      expect(screen.queryByPlaceholderText(LONG)).toBeNull();
    });

    it("starts from the pattern already in use", () => {
      setup({ format: { kind: "date", pattern: "DD.MM", locale: "id" } });
      const input = openCustom();

      expect((input as HTMLInputElement).value).toBe("DD.MM");
    });
  });
});
