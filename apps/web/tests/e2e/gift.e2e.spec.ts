import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The *Kado Digital* section on a **published** page.
 *
 * The first assertion is deliberately unglamorous — **the page returns 200** —
 * for the same reason `cover-block.e2e.spec.ts` opens that way: a block whose
 * `components` is an HTML string renders perfectly on the canvas and is a
 * guaranteed 500 on `/i/[slug]`, because GrapesJS parses strings through
 * `DOMParser` and Node has none. Nothing catches that until a test actually
 * places the block on a published page.
 *
 * Everything after it is the guest's side of the feature: tap *Salin*, and the
 * account number is on the clipboard.
 */
test.describe("Digital gift block", () => {
  const gift = fixtures().gift;

  // A gift section is read by strangers with the link, not by the owner.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders on a published page instead of throwing", async ({ request }) => {
    const res = await request.get(`/i/${gift.slug}`);

    expect(res.status()).toBe(200);

    const html = await res.text();
    expect(html).toContain("Kado Digital");
    // Both seeded cards, so a regression that drops the account children — the
    // thing that makes this block a gift section rather than a heading — fails
    // here rather than silently rendering an empty box.
    expect(html).toContain("Bank BCA");
    expect(html).toContain("1234567890");
    expect(html).toContain("GoPay");
  });

  test("copies the account number and says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`/i/${gift.slug}`);

    const card = page.locator('[data-gift="account"]').first();
    const notice = card.locator('[data-gift="copied"]');

    await expect(notice).toBeHidden();

    await card.locator('[data-gift="copy"]').click();

    await expect(notice).toBeVisible();

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe("1234567890");
  });

  test("hides the QRIS section when no image has been chosen", async ({ page }) => {
    await page.goto(`/i/${gift.slug}`);

    // Present in the markup — it has to be, or a designer could never style it
    // on the canvas — but taken down at runtime, because an `<img>` with no
    // `src` on a wedding page is a visible defect.
    await expect(page.locator('[data-gift="qris"]')).toBeAttached();
    await expect(page.locator('[data-gift="qris"]')).toBeHidden();
  });
});
