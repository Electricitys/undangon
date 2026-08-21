import { describe, expect, it } from "vitest";
import { isInteractiveTag, linkDefinition, safeHref } from "./link";

const TAB = "\u0009";
const LF = "\u000a";
const CR = "\u000d";
const NUL = "\u0000";
const VT = "\u000b";
const FF = "\u000c";

describe("a safe href", () => {
  it.each([
    "https://example.com/rsvp",
    "http://example.com",
    "https://wa.me/628123",
    "mailto:someone@example.com",
    "tel:+628123456",
    "#agenda",
    "/gallery",
    "rsvp",
    "../gallery",
    "https://x/a%20b",
  ])("allows %s", (value) => {
    expect(safeHref(value)).toBe(value);
  });

  /**
   * WARNING: the reason this function exists. An `href` can be **bound to a
   * content field**, so the value is typed by a customer and rendered into an
   * anchor on a page every guest opens.
   */
  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "  javascript:alert(1)  ",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "blob:https://x/abc",
    "about:blank",
  ])("refuses %s", (value) => {
    expect(safeHref(value)).toBeNull();
  });

  /**
   * Browsers ignore control characters and whitespace *inside* a scheme, so each
   * of these still executes. Testing the raw string would let them all through —
   * which is why the probe is stripped before any decision is made.
   */
  it("refuses a scheme split by control characters", () => {
    for (const gap of [TAB, LF, CR, NUL, VT, FF, " "]) {
      expect(safeHref(`java${gap}script:alert(1)`)).toBeNull();
    }
  });

  /** A standard way past a check that only looked for `http`. */
  it("refuses a protocol-relative URL", () => {
    expect(safeHref("//evil.example.com")).toBeNull();
  });

  it("refuses an unknown scheme", () => {
    expect(safeHref("ftp://example.com")).toBeNull();
    expect(safeHref("intent://x")).toBeNull();
  });

  it.each([undefined, null, "", "   ", 42, {}])(
    "refuses the non-value %s",
    (value) => {
      expect(safeHref(value)).toBeNull();
    },
  );

  /** Returns the **original**, so encoding and case survive the check. */
  it("does not rewrite what it allows", () => {
    expect(safeHref("  https://Example.com/A%20B  ")).toBe(
      "https://Example.com/A%20B",
    );
  });
});

describe("interactive content", () => {
  /** The HTML spec forbids these inside an `<a>`. */
  it.each(["a", "button", "input", "select", "textarea", "label", "iframe"])(
    "treats %s as interactive",
    (tag) => {
      expect(isInteractiveTag(tag)).toBe(true);
    },
  );

  it("is case-insensitive, because parsed markup is not normalised", () => {
    expect(isInteractiveTag("BUTTON")).toBe(true);
  });

  it.each(["div", "span", "img", "h1", "p", "section"])(
    "treats %s as wrappable",
    (tag) => {
      expect(isInteractiveTag(tag)).toBe(false);
    },
  );

  it.each([undefined, null, 42])("refuses the non-tag %s", (tag) => {
    expect(isInteractiveTag(tag)).toBe(false);
  });
});

describe("the link definition", () => {
  /** GrapesJS mutates a definition it is handed, so this must not be shared. */
  it("is a fresh object every call", () => {
    expect(linkDefinition()).not.toBe(linkDefinition());
    expect(linkDefinition()).toEqual({ type: "link", name: "Link" });
  });

  it("takes extras for the caller to decide", () => {
    expect(linkDefinition({ style: { display: "block" } })).toEqual({
      type: "link",
      name: "Link",
      style: { display: "block" },
    });
  });
});
