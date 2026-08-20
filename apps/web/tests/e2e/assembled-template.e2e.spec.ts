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

  /**
   * The self-hosted half, and the bug a designer actually reported: a clip picked
   * through **Choose file** published as a YouTube embed.
   *
   * The fixture is stored the way the old plugin left it — the mp4 on the `src`
   * prop and a stale embed URL on `attributes.src` — because
   * `ComponentImage`'s constructor copies the attribute *over* the prop while the
   * component is being built. So the repair has to happen on the JSON before
   * `grapesjs.init`, and this is the only test that proves it does on the real
   * render path rather than in isolation.
   */
  test("publishes a self-hosted video's own file, not a stale embed URL", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    expect(html).toContain("/media/e2e-clip.mp4");
    // The provider stays self-hosted: a `<video>`, and the seed URL gone entirely.
    expect(html).toContain("<video");
    expect(html).not.toContain("youtube-nocookie.com/embed/?");
  });

  /**
   * The three attributes an autoplaying video needs together, on a node stored
   * with only one of them.
   *
   * `autoplay` alone is inert — every browser refuses to autoplay audible media —
   * and `playsinline` is what stops iOS Safari taking over the screen instead of
   * playing in the page. Asserted on the published page rather than in isolation
   * because the repair runs pre-`init` on this exact render path, and because a
   * missing `muted` fails **silently**: the markup looks right and nothing plays.
   */
  test("publishes autoplay, muted and playsinline together", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    const tag = /<video[^>]*srg-e2e-autoplay[^>]*>/.exec(html)?.[0] ?? "";
    expect(tag, "the autoplay fixture must publish a <video>").not.toBe("");
    expect(tag).toContain("autoplay");
    expect(tag).toContain("muted");
    expect(tag).toContain("playsinline");
    // Core seeds this on every video; it means nothing on a `<video>` element.
    expect(tag).not.toContain("allowfullscreen");
  });

  /**
   * `&autoplay=1` in an embed URL is inert on its own: Chrome's default allowlist
   * for the autoplay permission is `self`, so a cross-origin frame only gets it if
   * the page delegates it. There is no `Permissions-Policy` header in the app, so
   * the attribute is the whole mechanism.
   */
  test("delegates autoplay to an embedded video's frame", async ({ request }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    const tag = /<iframe[^>]*youtube-nocookie[^>]*>/.exec(html)?.[0] ?? "";
    expect(tag, "the embed fixture must publish an <iframe>").not.toBe("");
    expect(tag).toMatch(/allow="[^"]*autoplay/);
  });

  /**
   * One component, one shape. Core renders a video into a wrapper `div` it invents
   * in the *view* layer, so the designer's classes sat on that wrapper on the
   * canvas and on the media element once published — which is what broke Tailwind
   * selectors written against the editor. The canvas now emits the media element
   * directly; this pins the published side of that contract so nothing puts the
   * wrapper back.
   */
  test("puts the block's classes on the media element itself", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();

    // Both providers, both tags, classes on the element and no wrapper between.
    expect(html).toMatch(/<video[^>]*class="[^"]*aspect-video/);
    expect(html).toMatch(/<iframe[^>]*class="[^"]*aspect-video/);
  });

  test("loads the font it declared", async ({ request }) => {
    const html = await (await request.get(`/i/${assembled.slug}`)).text();
    expect(html).toContain("@font-face");
    expect(html).toContain("Cormorant Garamond");
  });
});
