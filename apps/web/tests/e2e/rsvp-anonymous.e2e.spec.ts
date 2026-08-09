import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The unaddressed and mis-addressed cases, which are more common than the happy
 * path and easier to get wrong.
 *
 * A host shares one plain link as well as the personal ones, and guests forward
 * their message to friends. Both have to land on a working invitation. The
 * failure this guards against is a page that 404s or 500s because there is
 * nobody to greet — turning "my cousin forwarded me the invite" into a broken
 * link on the day.
 */
test.describe("Published invitation without a guest", () => {
  const paid = fixtures().paid;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders the plain link, and explains the missing form", async ({ page }) => {
    const response = await page.goto(`/i/${paid.slug}`);

    expect(response?.status()).toBe(200);
    // Not an error, and not a form that could only fail: the block says why.
    await expect(page.getByText(/tautan pribadi/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Kirim" })).toBeHidden();
  });

  test("degrades to the generic page for an unknown code", async ({ page }) => {
    const response = await page.goto(`/i/${paid.slug}?to=definitelynotacode`);

    // 200, deliberately. A forwarded or stale code must show the invitation, not
    // a 404 — and it must not confirm whether that code exists anywhere.
    expect(response?.status()).toBe(200);
    await expect(page.getByText(/tautan pribadi/i)).toBeVisible();
  });

  test("keeps a personalised link out of the index", async ({ page }) => {
    await page.goto(`/i/${paid.slug}?to=${paid.guestCodes[0]}`);

    // The code is a capability. `app/robots.ts` disallows `/i/` already; this is
    // the second guarantee, one that does not depend on a crawler reading it.
    const robots = page.locator('head meta[name="robots"]');
    await expect(robots).toHaveAttribute("content", /noindex/);
  });

  test("serves the guest a QR without touching the database", async ({
    request,
  }) => {
    const res = await request.get(
      `/i/${paid.slug}/qr/${paid.guestCodes[0]}`,
    );

    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/svg+xml");

    // A made-up code renders a perfectly valid QR too — that is what stops the
    // route being used to discover which codes are real.
    const madeUp = await request.get(`/i/${paid.slug}/qr/notarealcode`);
    expect(madeUp.status()).toBe(200);
  });
});
