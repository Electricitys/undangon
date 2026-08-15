import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The gallery, and its lightbox.
 *
 * On its own invitation for the same reason the cover is: the lightbox is
 * `fixed inset-0 z-50`, so once open it swallows every click on the page.
 *
 * Everything asserted here is script-only — opening, arrowing, closing, and where focus
 * lands. A headless render can prove the markup and the bindings; it cannot prove that
 * tapping the second photo shows the second photo.
 */
test.describe("Gallery", () => {
  const gallery = fixtures().gallery;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders every photo with its own src", async ({ page }) => {
    const response = await page.goto(`/i/${gallery.slug}`);
    expect(response?.status()).toBe(200);

    const images = page.locator('[data-gallery="item"] img');
    await expect(images).toHaveCount(2);

    const srcs = await images.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("src")),
    );

    // Distinct, not just two: an earlier repeater test counted matches and would have
    // passed with the same picture rendered twice.
    expect(new Set(srcs).size).toBe(2);
  });

  test("starts closed, so the overlay is not covering the page", async ({ page }) => {
    await page.goto(`/i/${gallery.slug}`);
    await expect(page.locator('[data-gallery="lightbox"]')).toHaveAttribute(
      "data-open",
      "false",
    );
  });

  test("opens on the photo that was tapped", async ({ page }) => {
    await page.goto(`/i/${gallery.slug}`);

    const second = page.locator('[data-gallery="item"]').nth(1);
    const expected = await second.locator("img").getAttribute("src");

    await second.click();

    const lightbox = page.locator('[data-gallery="lightbox"]');
    await expect(lightbox).toHaveAttribute("data-open", "true");
    await expect(page.locator('[data-gallery="stage"]')).toHaveAttribute(
      "src",
      expected!,
    );
    await expect(page.locator('[data-gallery="counter"]')).toHaveText("2 / 2");
    await expect(page.locator('[data-gallery="lightbox-caption"]')).toHaveText(
      "Prewedding",
    );
  });

  test("arrows through the photos and wraps", async ({ page }) => {
    await page.goto(`/i/${gallery.slug}`);
    await page.locator('[data-gallery="item"]').first().click();

    await expect(page.locator('[data-gallery="counter"]')).toHaveText("1 / 2");

    await page.getByRole("button", { name: "Foto berikutnya" }).click();
    await expect(page.locator('[data-gallery="counter"]')).toHaveText("2 / 2");

    // Wraps rather than dead-ending, in both directions.
    await page.getByRole("button", { name: "Foto berikutnya" }).click();
    await expect(page.locator('[data-gallery="counter"]')).toHaveText("1 / 2");

    await page.keyboard.press("ArrowLeft");
    await expect(page.locator('[data-gallery="counter"]')).toHaveText("2 / 2");
  });

  test.describe("closing", () => {
    const closed = '[data-gallery="lightbox"][data-open="false"]';

    test("closes on Escape", async ({ page }) => {
      await page.goto(`/i/${gallery.slug}`);
      await page.locator('[data-gallery="item"]').first().click();
      await page.keyboard.press("Escape");
      await expect(page.locator(closed)).toBeAttached();
    });

    test("closes on the button", async ({ page }) => {
      await page.goto(`/i/${gallery.slug}`);
      await page.locator('[data-gallery="item"]').first().click();
      /**
       * `dispatchEvent`, not `click`: Next's **dev-overlay portal** sits over the top-right
       * corner and the browser delivers a real click there instead. That is an artifact of
       * running against `next dev` — a guest never meets it — and `force` does not help,
       * because it only skips Playwright's own actionability checks and not the browser's
       * hit-testing.
       *
       * This still exercises the real handler: the listener is delegated on the section and
       * resolves its target with `closest()`, so a dispatched click bubbles and matches
       * exactly as a tap would. Genuine hit-testing is covered by the backdrop test below,
       * which deliberately clicks for real.
       */
      await page.locator('[data-gallery="close"]').dispatchEvent("click");
      await expect(page.locator(closed)).toBeAttached();
    });

    test("closes on the backdrop but not on the photo", async ({ page }) => {
      await page.goto(`/i/${gallery.slug}`);
      await page.locator('[data-gallery="item"]').first().click();

      // A click on the photo itself must not close — that is the thing being looked at.
      await page.locator('[data-gallery="stage"]').click();
      await expect(page.locator('[data-gallery="lightbox"]')).toHaveAttribute(
        "data-open",
        "true",
      );

      // The backdrop is the overlay itself, so hit a corner well away from the content.
      await page.locator('[data-gallery="lightbox"]').click({
        position: { x: 4, y: 4 },
      });
      await expect(page.locator(closed)).toBeAttached();
    });
  });

  test("opens from the keyboard", async ({ page }) => {
    /**
     * A `<figure>` is not focusable on its own, so without `tabindex` a keyboard user
     * could not open the lightbox at all — and there was nothing for focus to return to on
     * close, which is how this was found.
     */
    await page.goto(`/i/${gallery.slug}`);

    const first = page.locator('[data-gallery="item"]').first();
    await first.focus();
    await expect(first).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.locator('[data-gallery="lightbox"]')).toHaveAttribute(
      "data-open",
      "true",
    );
  });

  test("moves focus into the lightbox and back out again", async ({ page }) => {
    // A `fixed inset-0` overlay that leaves focus behind it is unusable by keyboard, and
    // returning focus to the tapped photo is what makes arrowing through and closing feel
    // like one gesture rather than two.
    await page.goto(`/i/${gallery.slug}`);

    const first = page.locator('[data-gallery="item"]').first();
    await first.click();
    await expect(page.locator('[data-gallery="close"]')).toBeFocused();

    // `dispatchEvent` for the dev-overlay reason above.
    await page.locator('[data-gallery="close"]').dispatchEvent("click");
    await expect(first).toBeFocused();
  });
});
