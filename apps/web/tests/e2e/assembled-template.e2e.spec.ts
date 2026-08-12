import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * Stage ④ of the generator, published.
 *
 * `assembleTemplate` is the deterministic half — sections in, `ProjectData` out —
 * and it is the piece where a bug is worst: it would be reproduced in *every*
 * template the generator ever writes, silently, because the shape it produces is
 * only wrong in ways the schema does not check.
 *
 * Its unit tests cover the shape. This covers the only claim that matters: what
 * it assembles renders on a real published page, through the headless renderer,
 * the runtime plugins and the server-side Tailwind compiler.
 *
 * The fixture is assembled without a model call, so this holds even with no API
 * credentials — which is the point. The half that can be verified is verified.
 */
test.describe("An assembled template", () => {
  const assembled = fixtures().assembled;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("publishes and renders", async ({ request }) => {
    const res = await request.get(`/i/${assembled.slug}`);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("Assembled Section");
  });

  test("emits the palette as CSS variables the sections resolve against", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    // One `:root` rule holding all six tokens — the thing that makes a generated
    // template recolourable by editing a single rule instead of forty classes.
    expect(html).toContain("--ink");
    expect(html).toContain("#2E2A25");
    // `--on-accent` is the token whose name differs from its camelCase field, so
    // it is the one a mapping bug would drop.
    expect(html).toContain("--on-accent");

    // And a utility that references one, compiled server-side.
    expect(html).toContain("var(--bg)");
    expect(html).toContain("background-color: var(--bg)");
  });

  test("resolves the content binding to its placeholder", async ({ request }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    // The assembler writes field defaults into the `values` record precisely so a
    // freshly generated template shows words rather than blanks. An unresolvable
    // binding renders empty, never literal — so the value's presence is the
    // assertion, and the path's absence only confirms nothing leaked.
    expect(html).toContain("Ayu");
    expect(html).not.toContain("content.values.brideName");
  });

  test("places a runtime block referenced by type alone", async ({ request }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    // `{ type: "srg-comp-gift-1" }` is the entire section. A type that did not
    // run in production would degrade to a bare div with no error, so content
    // only that block produces is the only honest check.
    expect(html).toContain("Kado Digital");
    expect(html).toContain("Bank BCA");
  });

  /**
   * The published-page half of the video-embed fix.
   *
   * `video-embed.test.ts` covers the serialization in isolation; this covers the
   * only claim that matters — that the resolved URL survives the *whole* pipeline:
   * the headless renderer, the runtime plugins, the server-side Tailwind compile
   * and `dangerouslySetInnerHTML`. The fixture is stored with no `src` on purpose,
   * so a missing plugin shows up here as a missing attribute rather than as
   * nothing at all.
   */
  test("resolves an embedded video's URL on the published page", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    expect(html).toContain("youtube-nocookie.com/embed/aqz-KE-bpKQ");
    // The privacy-preserving host, and not the tracking one.
    expect(html).not.toContain("www.youtube.com/embed");
    // `rel=0` stops YouTube suggesting other channels' videos when the clip ends;
    // GrapesJS defaults it to 1, so this pins the block's override.
    expect(html).toContain("rel=0");
    expect(html).toContain("modestbranding=1");
  });

  test("loads the font it declared", async ({ request }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();
    expect(html).toContain("@font-face");
    expect(html).toContain("Cormorant Garamond");
  });
});
