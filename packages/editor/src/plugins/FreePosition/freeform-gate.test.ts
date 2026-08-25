// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { hasAbsoluteElementChild } from "./free-position-gate";

/**
 * The derivation half of the freeform question ([ADR 0047]), against a real DOM.
 *
 * jsdom resolves inline `position` through `getComputedStyle`, which is exactly
 * the read the resolver makes — classes would need a layout engine, but the
 * *walk* (children only, element nodes only, absolute only) is what this pins.
 */
const tree = (html: string): HTMLElement => {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.appendChild(host);
  return host.firstElementChild as HTMLElement;
};

describe("deriving freeform from the children", () => {
  it("sees an absolutely positioned element child", () => {
    const el = tree(`<section><div style="position: absolute"></div></section>`);
    expect(hasAbsoluteElementChild(el)).toBe(true);
  });

  it("ignores static children and bare text", () => {
    const el = tree(`<section>loose text<div></div><p style="position: relative"></p></section>`);
    expect(hasAbsoluteElementChild(el)).toBe(false);
  });

  /** A `fixed` child was never positioned against this container. */
  it("does not count a fixed child", () => {
    const el = tree(`<section><div style="position: fixed"></div></section>`);
    expect(hasAbsoluteElementChild(el)).toBe(false);
  });

  /**
   * Direct children only: a free grandchild belongs to *its* parent's question.
   * The nesting rule is what keeps a layout row inside a freeform poster sorting
   * its own children.
   */
  it("does not look past the direct children", () => {
    const el = tree(
      `<section><div><span style="position: absolute"></span></div></section>`,
    );
    expect(hasAbsoluteElementChild(el)).toBe(false);
  });

  it("is false for an empty container", () => {
    expect(hasAbsoluteElementChild(tree(`<section></section>`))).toBe(false);
  });
});
