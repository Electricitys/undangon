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
 *
 * Both cases used to render an explanatory line **instead of** a form. They now
 * render the public form: a name field and Hadir / Tidak Hadir, whose answer is
 * self-declared and lands in `wishes` rather than on a guest row. See
 * `public-rsvp.e2e.spec.ts` for what that answer does and does not do.
 */
test.describe("Published invitation without a guest", () => {
  const paid = fixtures().paid;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders the plain link, and offers the public form", async ({ page }) => {
    const response = await page.goto(`/i/${paid.slug}`);

    expect(response?.status()).toBe(200);
    // Asked who they are, because nobody addressed this page to them.
    await expect(page.getByLabel("Nama Anda")).toBeVisible();
    await expect(page.getByRole("button", { name: "Kirim" })).toBeVisible();
    // The old explanatory line is what this branch used to show *instead of* a
    // form. It has no place here now.
    await expect(page.getByText(/tautan pribadi/i)).toBeHidden();
  });

  test("degrades to the public form for an unknown code", async ({ page }) => {
    const response = await page.goto(`/i/${paid.slug}?to=definitelynotacode`);

    // 200, deliberately. A forwarded or stale code must show the invitation, not
    // a 404 — and it must not confirm whether that code exists anywhere.
    expect(response?.status()).toBe(200);

    /**
     * `data-guest-code` is stamped only for a guest that actually resolved, so an
     * unknown code is indistinguishable from no code at all — by construction, in
     * `renderPublicProject`, rather than by this page choosing to be discreet.
     *
     * That is also what makes a stale code useful rather than a dead end: the
     * reader can still answer, as themselves.
     */
    await expect(page.getByLabel("Nama Anda")).toBeVisible();
    // No greeting, because there is nobody to greet — and in particular it must not
    // say the code was wrong.
    await expect(page.getByText(/definitelynotacode/i)).toBeHidden();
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
