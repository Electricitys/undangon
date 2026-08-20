/**
 * What a Radix menu needs that jsdom does not have — imported by the handful of
 * tests that render React, never globally.
 *
 * ## Why this is an import and not a `setupFiles` entry
 *
 * Because the other 828 tests in this package **must keep running in `node`**,
 * and that is load-bearing rather than incidental. `DOMParser` does not exist in
 * Node, which is precisely how `blocks/` and the block tests catch a `components`
 * given as an HTML string — the mistake that renders in the editor and 500s the
 * published page (ADR 0007). Switching the suite's environment to `jsdom` would
 * hand every one of those tests a working `DOMParser` and quietly disarm the
 * guard.
 *
 * So DOM tests opt in per file, with vitest's docblock:
 *
 * ```ts
 * // @vitest-environment jsdom
 * import "../../../test/dom";
 * ```
 *
 * ## What each shim is for
 *
 * Radix positions a menu with Floating UI, which observes the trigger and
 * measures it; jsdom implements neither observer nor layout. None of this
 * simulates layout — it makes the code that *asks* about layout survive, so the
 * assertions can be about which items a menu contains, which is the part that has
 * real rules behind it.
 */

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
}

if (typeof globalThis.DOMRect === "undefined") {
  globalThis.DOMRect = class {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0,
    ) {}
    top = 0;
    right = 0;
    bottom = 0;
    left = 0;
    toJSON() {
      return this;
    }
    static fromRect(rect?: DOMRectInit) {
      return new globalThis.DOMRect(rect?.x, rect?.y, rect?.width, rect?.height);
    }
  } as never;
}

// Radix's focus and dismiss layers call all three; jsdom defines none of them.
for (const name of [
  "hasPointerCapture",
  "setPointerCapture",
  "releasePointerCapture",
  "scrollIntoView",
] as const) {
  if (!(name in Element.prototype)) {
    Object.defineProperty(Element.prototype, name, {
      value: () => false,
      writable: true,
    });
  }
}
