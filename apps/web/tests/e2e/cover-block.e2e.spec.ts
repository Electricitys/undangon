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
