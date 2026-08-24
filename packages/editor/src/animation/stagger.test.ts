// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { canStagger, staggerTargets } from "./stagger";

/** Builds a tree from HTML and hands back the root. */
const tree = (html: string): Element => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host.firstElementChild!;
};

describe("which descendants a stagger would move", () => {
  it("takes every animated descendant, in document order", () => {
    const container = tree(`
      <section>
        <h1 data-anim-in="rise">one</h1>
        <p data-anim-in="fade">two</p>
        <p data-anim-in="drift">three</p>
      </section>
    `);

    expect(staggerTargets(container).map((el) => el.textContent)).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("reaches deeper than direct children", () => {
    // The runtime uses `querySelectorAll`, not `children` — a wrapper div
    // between the section and its content must not hide the content from it.
    const container = tree(`
      <section>
        <div><h1 data-anim-in="rise">one</h1></div>
        <div><p data-anim-in="fade">two</p></div>
      </section>
    `);

    expect(staggerTargets(container)).toHaveLength(2);
  });

  it("ignores a descendant with no entrance", () => {
    const container = tree(`
      <section>
        <h1 data-anim-in="rise">one</h1>
        <p>not animated</p>
        <p data-anim-loop="float">loops only</p>
      </section>
    `);

    expect(staggerTargets(container)).toHaveLength(1);
  });

  /**
   * ⚠️ The rule the runtime states as `closest(...) !== container`: the nearest
   * stagger container owns the row, so the delays never compound.
   */
  it("gives up rows a nested container has claimed", () => {
    const container = tree(`
      <section>
        <h1 data-anim-in="rise">mine</h1>
        <div data-anim-stagger="80">
          <p data-anim-in="fade">theirs</p>
          <p data-anim-in="fade">theirs too</p>
        </div>
      </section>
    `);

    expect(staggerTargets(container).map((el) => el.textContent)).toEqual([
      "mine",
    ]);
  });

  it("excludes a candidate that is itself a stagger container", () => {
    // `closest` starts at the element, so such a row owns itself.
    const container = tree(`
      <section>
        <h1 data-anim-in="rise">mine</h1>
        <div data-anim-in="fade" data-anim-stagger="80">
          <p data-anim-in="fade">nested</p>
        </div>
      </section>
    `);

    expect(staggerTargets(container).map((el) => el.textContent)).toEqual([
      "mine",
    ]);
  });

  it("does not count the container itself", () => {
    const container = tree(`
      <section data-anim-in="rise">
        <h1 data-anim-in="rise">one</h1>
        <p data-anim-in="fade">two</p>
      </section>
    `);

    expect(staggerTargets(container)).toHaveLength(2);
  });
});

describe("whether a stagger is worth offering", () => {
  it("needs two rows, because one cannot be staggered against anything", () => {
    expect(canStagger(tree(`<section><h1 data-anim-in="rise">a</h1></section>`))).toBe(
      false,
    );
    expect(
      canStagger(
        tree(
          `<section><h1 data-anim-in="rise">a</h1><p data-anim-in="fade">b</p></section>`,
        ),
      ),
    ).toBe(true);
  });

  it("says no to a container with nothing animated in it", () => {
    expect(canStagger(tree(`<section><p>plain</p></section>`))).toBe(false);
  });
});
