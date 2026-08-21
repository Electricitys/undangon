import { describe, expect, it } from "vitest";
import {
  CONVERTS_TO_LINK,
  convertsToLink,
  isInteractiveTag,
  linkDefinition,
  safeHref,
} from "./link";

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
  /**
   * ⚠️ **Backslashes, which browsers treat as slashes.**
   *
   * WHATWG URL normalises `\` to `/` for special schemes, so every one of these
   * resolves off-site against an `https:` page — verified against Node's own URL
   * parser, which runs the same algorithm:
   *
   * | typed | resolves to |
   * |---|---|
   * | `/\evil.example` | `https://evil.example/` |
   * | `\\evil.example` | `https://evil.example/` |
   *
   * The first slipped past a `//`-only check via the root-relative allowance; the
   * second slipped past the *scheme-less* allowance, because it contains no colon.
   * An open redirect from a customer-typed content field, not XSS — the scheme
   * allowlist still holds — but it is somebody else's site under our invitation.
   */
  it("refuses a backslash spelling of a protocol-relative URL", () => {
    const BS = String.fromCharCode(92);
    expect(safeHref(`/${BS}evil.example`)).toBeNull();
    expect(safeHref(`${BS}${BS}evil.example`)).toBeNull();
    expect(safeHref(`/${BS}${BS}evil.example`)).toBeNull();
    expect(safeHref(`${BS}/evil.example`)).toBeNull();
  });

  it("still allows an ordinary relative URL that happens to contain a colon", () => {
    // `includes(":")` treated this as a scheme and refused it — and refusing means
    // dropping the attribute, so the link vanished rather than visibly failing.
    expect(safeHref("rsvp?time=10:00")).toBe("rsvp?time=10:00");
    expect(safeHref("gallery#at:noon")).toBe("gallery#at:noon");
    expect(safeHref("/rsvp?time=10:00")).toBe("/rsvp?time=10:00");
  });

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

describe("what becomes a link versus what may not contain one", () => {
  /**
   * ⚠️ **Two questions that were answered by one set.**
   *
   * `isInteractiveTag` answers *"may this live inside an `<a>`?"*.
   * `convertsToLink` answers *"is this a control whose whole job is to be
   * clicked?"* — and only for those is rebuilding it as an anchor an improvement.
   *
   * `core:wrap-in-link` used the first for both, so *Turn into link* on a `video`
   * rebuilt it as an anchor: playback gone, `src`/`poster` left as meaningless
   * attributes, and the menu label saying it had turned it into a link. Locked
   * block internals were protected only by accident (`LOCK_PROPS` restricts
   * `draggable`); `plugins/VideoEmbed` outside a block was not.
   */
  it("converts only the things that are really controls", () => {
    ["a", "button", "input", "label"].forEach((tag) =>
      expect(convertsToLink(tag)).toBe(true),
    );
  });

  it("refuses to convert media and embeds, which conversion would destroy", () => {
    [
      "video",
      "audio",
      "iframe",
      "embed",
      "object",
      "details",
      "summary",
      "select",
      "textarea",
    ].forEach((tag) => {
      // Interactive, so it may not be wrapped…
      expect(isInteractiveTag(tag)).toBe(true);
      // …and not a control, so it may not be converted either. Both refused is
      // the honest answer; `canWrapInLink` hides the menu item entirely.
      expect(convertsToLink(tag)).toBe(false);
    });
  });

  it("keeps every convertible tag inside the may-not-nest set", () => {
    // If a tag could be converted but were legal inside an anchor, `canWrapInLink`
    // would wrap it instead and the conversion branch would be dead.
    CONVERTS_TO_LINK.forEach((tag) => expect(isInteractiveTag(tag)).toBe(true));
  });

  it("is case-insensitive, like its sibling", () => {
    expect(convertsToLink("BUTTON")).toBe(true);
    expect(convertsToLink("VIDEO")).toBe(false);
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
