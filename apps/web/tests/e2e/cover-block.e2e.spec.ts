import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The cover block on a **published** page.
 *
 * This spec exists because of a defect that shipped and nothing caught: the
 * cover's markup was an HTML string, GrapesJS parses those through `DOMParser`,
 * and `DOMParser` does not exist in Node. A placed cover was therefore a
 * guaranteed 500 on `/i/[slug]` — invisible until somebody actually used the
 * block, because nothing parses a component type that is never instantiated.
 *
 * So the first assertion here is deliberately unglamorous: **the page returns
 * 200**. Everything else is a bonus.
 */
test.describe("Cover block", () => {
  const cover = fixtures().cover;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders on a published page instead of throwing", async ({ request }) => {
    const res = await request.get(`/i/${cover.slug}`);

    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("The Wedding of");
    expect(html).toContain("Kepada Yth.");
  });

  test("addresses the guest server-side through the guest data source", async ({
    request,
  }) => {
    const res = await request.get(`/i/${cover.slug}?to=${cover.guestCode}`);
    expect(res.status()).toBe(200);

    // Rendered by `renderProjectData` before anything reaches the browser — this
    // is the `guest.values.greeting` binding resolving, not the client script.
    expect(await res.text()).toContain("Bapak Budi Santoso");
  });

  /**
   * The no-flash contract. The cover's initial state has to be in the **markup**,
   * because GrapesJS emits component scripts as one `<script>` after all of it —
   * so a cover that ships `data-open="false"` and is flipped by that script shows
   * the guest the entire invitation first, then fades the cover in over it.
   */
  test("ships already open, so the invitation is never seen first", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${cover.slug}`)).text();

    /**
     * Scoped to the cover's own tag, not the whole document. A page-wide
     * `not.toContain('data-open="false"')` can never pass: the compiled utility
     * for `data-[open=false]:opacity-0` emits a selector containing that exact
     * string, so the assertion would fail on the stylesheet rather than the state.
     */
    const coverTag = html.match(/<div[^>]*\bsrg-dialog\b[^>]*>/)?.[0];

    expect(coverTag, "no cover root in the published markup").toBeTruthy();
    expect(coverTag).toContain('data-open="true"');
    expect(coverTag).not.toContain('data-open="false"');
  });

  /**
   * The other half of shipping it open: with JavaScript blocked the button that
   * opens the cover is dead, so without this the guest is behind a full-screen
   * panel with no way in. ADR 0018 treats that as non-negotiable.
   */
  test("stays readable with JavaScript blocked", async ({ request }) => {
    const html = await (await request.get(`/i/${cover.slug}`)).text();

    expect(html).toContain("<noscript>");
    expect(html).toContain("srg-dialog:not([data-srg-loader])");
  });

  test("renders empty, never a literal token, with no personal link", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${cover.slug}`)).text();

    // The documented rule for every binding in this codebase. A visible
    // `{{…}}` on somebody's wedding invitation is the failure being prevented.
    expect(html).not.toContain("guest.values.greeting");
    expect(html).not.toContain("{{");
    // The label still renders, so the layout a designer built does not collapse.
    expect(html).toContain("Kepada Yth.");
  });
});

/**
 * The background-music node, which for a long time could not be pointed at a
 * file by any route: it was a typeless definition, so GrapesJS resolved it to
 * the *default* component (traits: `id` and `title`) and it had no `src` field
 * anywhere — while the asset panel told users to select it and click one.
 *
 * It is a real `video` component with `provider: "so"` now. These assert the two
 * halves that only show up on a published page: that it still serialises as the
 * hidden `.media-player` the cover's own script queries, and that it no longer
 * carries a third party's demo URL.
 */
test.describe("Cover audio", () => {
  const cover = fixtures().cover;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("publishes as the hidden media-player the cover script starts", async ({ request }) => {
    const html = await (await request.get(`/i/${cover.slug}`)).text();

    const player = html.match(/<video[^>]*class="[^"]*media-player[^"]*"[^>]*>/);
    expect(player, "the cover must publish a .media-player element").not.toBeNull();
    // `mediaMode: "audio"` is the visibility, so the element must not be seen.
    expect(player![0]).toContain("hidden");
  });

  test("ships with no source, rather than pointing at a third party", async ({ request }) => {
    const html = await (await request.get(`/i/${cover.slug}`)).text();
    expect(html).not.toContain("placeholder.guru");
  });
});
