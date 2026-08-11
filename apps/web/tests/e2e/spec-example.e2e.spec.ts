import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The worked example inside `EDITOR_SPEC`, published.
 *
 * That example is the highest-leverage text in the whole prompt: a model copies
 * its shape far more faithfully than it follows the prose around it. Which makes
 * it the worst place in the codebase for a mistake — a wrong `control`/`type`
 * pair or a stray HTML string there gets reproduced in every template the
 * generator ever writes.
 *
 * `packages/editor/src/spec/spec.test.ts` checks it statically. This checks the
 * thing that actually matters: seeded as a real invitation and fetched from the
 * real published route, **it renders** — through the headless renderer, the
 * runtime plugins, and the server-side Tailwind compiler.
 *
 * If this fails, the fix is the example, not the test.
 */
test.describe("The editor spec's worked example", () => {
  const specExample = fixtures().specExample;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders on a published page", async ({ request }) => {
    const res = await request.get(`/i/${specExample.slug}`);
    expect(res.status()).toBe(200);

    const html = await res.text();

    // Literal copy from the example's own text nodes.
    expect(html).toContain("The Wedding Of");
    expect(html).toContain("Kepada Yth.");
  });

  test("resolves its content-field bindings instead of rendering a token", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${specExample.slug}`)).text();

    // `content.values.brideName` has the placeholder "Ayu". A binding that failed
    // to resolve renders **empty, never literal** — so the token's absence proves
    // nothing on its own and the value's presence is the real assertion.
    expect(html).toContain("Ayu");
    expect(html).not.toContain("content.values.brideName");
    expect(html).not.toContain("{{");
  });

  test("places the runtime blocks it references", async ({ request }) => {
    const html = await (await request.get(`/i/${specExample.slug}`)).text();

    // A component type that does not run in `production` degrades to a bare div
    // with no error, so the only way to know the one-line references worked is to
    // look for content that only those blocks produce.
    expect(html).toContain("Konfirmasi Kehadiran"); // srg-comp-rsvp-1
    expect(html).toContain("Kado Digital"); // srg-comp-gift-1
  });

  test("actually loads the font it declares", async ({ request }) => {
    const html = await (await request.get(`/i/${specExample.slug}`)).text();

    // The example first shipped `{ family: "Cormorant Garamond" }` with no `id`.
    // The font plugin rejected it, emitted no `@font-face`, and the page fell
    // back to a system serif — silently. The only trace was one line in a
    // dev-server log, and every template generated from that example would have
    // inherited the bug.
    expect(html).toContain("@font-face");
    expect(html).toContain("Cormorant Garamond");
  });

  test("carries CSS for the palette tokens and the utilities that use them", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${specExample.slug}`)).text();

    // The `:root` rule the spec insists on, and a utility referencing it. Together
    // these prove the token pattern the spec teaches actually survives to the page
    // — which is the whole reason for recommending it.
    expect(html).toContain("--accent");
    expect(html).toContain("var(--ink)");
  });
});
