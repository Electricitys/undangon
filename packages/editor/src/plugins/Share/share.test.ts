import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { GjsPluginShareBlock } from "./grapesjs-plugin";
import { canonicalInvitationUrl } from "./canonical-url";

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginShareBlock],
  } as never);

const dropShare = (editor: Editor): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: "srg-comp-share-1" });
  return block!;
};

const ORIGIN = "https://undangon.com";

describe("canonicalInvitationUrl", () => {
  /**
   * The security property, asserted directly. A guest's `?to=` code lets whoever
   * holds it read that guest's name and reply on their behalf, so a share button that
   * propagated it would hand that capability to a whole group chat.
   */
  it("strips a guest capability code", () => {
    expect(canonicalInvitationUrl(ORIGIN, "/i/ayu-budi")).toBe(
      `${ORIGIN}/i/ayu-budi`,
    );
  });

  it("finds the slug by its /i/ segment, not by taking the last one", () => {
    // `slugFromPath` in the wishes block takes the last segment, which on this path
    // returns "preview". A host proofreading must still get the real public URL.
    expect(canonicalInvitationUrl(ORIGIN, "/i/ayu-budi/preview")).toBe(
      `${ORIGIN}/i/ayu-budi`,
    );
  });

  it.each([
    ["a bare path", "/i/ayu-budi"],
    ["a trailing slash", "/i/ayu-budi/"],
    ["a preview path", "/i/ayu-budi/preview"],
    ["a qr path", "/i/ayu-budi/qr/somecode"],
  ])("never emits a capability code for %s", (_label, pathname) => {
    const url = canonicalInvitationUrl(ORIGIN, pathname);
    expect(url).toBe(`${ORIGIN}/i/ayu-budi`);
    // The blanket assertion, so a future rewrite that reintroduces the query cannot
    // pass by happening to satisfy the specific cases above.
    expect(url).not.toContain("to=");
    expect(url).not.toContain("?");
    expect(url).not.toContain("#");
  });

  it("returns empty rather than a broken URL when there is no slug", () => {
    // What the block sees if it is dropped somewhere other than an invitation page.
    // It goes quiet; it must not offer a button that copies an origin.
    expect(canonicalInvitationUrl(ORIGIN, "/")).toBe("");
    expect(canonicalInvitationUrl(ORIGIN, "/i")).toBe("");
    expect(canonicalInvitationUrl("", "/i/ayu-budi")).toBe("");
  });

  it("falls back to the last segment for a path with no /i/ marker", () => {
    // Templates render at `/t/<slug>`. Not the block's home, but it should degrade to
    // something coherent rather than to empty.
    expect(canonicalInvitationUrl(ORIGIN, "/t/klasik")).toBe(`${ORIGIN}/i/klasik`);
  });
});

describe("srg-comp-share-1", () => {
  it("drops with a link row, a copy button and a WhatsApp link", () => {
    const editor = headless();
    const block = dropShare(editor);
    const html = editor.getHtml();

    expect(block.get("type")).toBe("srg-comp-share-1");
    for (const hook of ["url", "copy", "whatsapp", "native", "copied", "message"]) {
      expect(html).toContain(`data-share="${hook}"`);
    }
  });

  it("ships the WhatsApp link with no href", () => {
    // The URL is only knowable at runtime, and there is no `href` binding. A seeded
    // `href="#"` would be a dead link on a page whose JS has not run.
    const editor = headless();
    dropShare(editor);
    const html = editor.getHtml();

    expect(html).toContain('data-share="whatsapp"');
    expect(html).not.toMatch(/data-share="whatsapp"[^>]*href=/);
  });

  it("keeps the outbound link from carrying the page URL as a referrer", () => {
    // The page URL *is* a capability when it has `?to=`, and no `Referrer-Policy`
    // header is configured. Authored, not scripted, so it holds with JS off.
    const editor = headless();
    dropShare(editor);
    expect(editor.getHtml()).toMatch(
      /data-share="whatsapp"[\s\S]*?rel="noopener noreferrer"/,
    );
  });

  it("hides the device share button until it is feature-detected", () => {
    // `navigator.share` exists on mobile and almost no desktop; a button that does
    // nothing is worse than one that is absent.
    const editor = headless();
    dropShare(editor);
    expect(editor.getHtml()).toMatch(/data-share="native"[^>]*hidden/);
  });

  it("locks its internals but stays a group boundary", () => {
    const editor = headless();
    const block = dropShare(editor);

    expect(block.get("srgGroup")).toBe(true);
    const container = block.components().at(0)!;
    expect(container.get("draggable")).toBe(false);
    expect(container.get("removable")).toBe(false);
  });

  it("backs every script-prop with a changeProp trait", () => {
    /**
     * A prop listed in `script-props` but not backed by `changeProp: true` never
     * reaches the script — GrapesJS writes it to an HTML attribute instead — and the
     * failure is silent. Table-driven so it stays true as traits are added.
     */
    const editor = headless();
    const block = dropShare(editor);

    const propNames = (block.get("script-props") ?? []) as string[];
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const changeProps = traits
      .map((trait) => (trait.get("changeProp") ? trait.get("name") : null))
      .filter(Boolean);

    for (const name of propNames) expect(changeProps).toContain(name);
  });

  describe("the serialized script", () => {
    const scriptSource = () => {
      const editor = headless();
      const block = dropShare(editor);
      return String(block.get("script"));
    };

    it("carries its own clipboard fallback rather than importing one", () => {
      /**
       * The tripwire. A `script` is serialized through `toString()` and evaluated with
       * **no module scope**, so an imported helper compiles, type-checks, lints,
       * renders — and throws `is not defined` at click time on the published page,
       * where no smoke test sees it. This is what stops a future tidy-up from
       * "de-duplicating" the copy shared with the gift block.
       */
      const source = scriptSource();
      expect(source).toContain("clipboard");
      expect(source).toContain("execCommand");
    });

    it("rebuilds the URL rather than filtering the current one", () => {
      const source = scriptSource();
      // Rebuilt from origin + slug…
      expect(source).toContain("loc.origin");
      // …and never by stripping a query, which keeps the path and so leaks
      // `/i/<slug>/preview`.
      expect(source).not.toContain('split("?")');
      expect(source).not.toContain("location.href");
    });

    it("defaults an absent [data-env] to the editor, not to production", () => {
      // The bug that hid the RSVP form and made the cover's forceOpen unreachable.
      expect(scriptSource()).toContain(
        'wrapper.getAttribute("data-env") || "production" : "editor"',
      );
    });
  });
});
