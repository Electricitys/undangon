import { expect, test, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * The Animation panel's typed fields, in the editor.
 *
 * `animation.e2e.spec.ts` covers the *published* half — the attributes, the CSS,
 * and the three ways a broken deploy could blank an invitation. This covers the
 * half only the editor has: what a designer can type into a duration, and what
 * that becomes in storage.
 *
 * ⚠️ The claim is always about the **stored attribute**, never the input's own
 * value. A box that shows `1.5s` while storage holds the slider's clamped `2000`
 * is exactly the bug this feature exists to remove, and asserting the box would
 * not notice it.
 */
test.describe("The Animation panel's typed times", () => {
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;
  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");
  const panel = (page: Page) => page.locator(".gjs-custom-animation-manager");

  /** The stored value, read off the component the editor actually holds. */
  const optsOf = (page: Page, selector: string) =>
    page.evaluate((sel) => {
      const frame = document.querySelector(
        "iframe.gjs-frame",
      ) as HTMLIFrameElement;
      const el = frame.contentDocument!.querySelector(sel);
      return el?.getAttribute("data-anim-in-opts") ?? null;
    }, selector);

  const openWithEntrance = async (page: Page) => {
    await page.goto(`/templates/editor/${template.slug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    await canvas(page).locator("#e2e-heading").click();

    // The panel is collapsed until asked for, and empty until a slot is added.
    await panel(page).getByRole("button", { name: "Animation" }).click();
    await panel(page).getByRole("button", { name: "Add animation" }).click();

    // The entrance row opens itself on `start()`; the duration box lives in it.
    await expect(panel(page).getByLabel(/^Value,/).first()).toBeVisible();
  };

  /**
   * The duration box, by its `aria-label` rather than by position: this panel
   * has one numeric box per parameter and they are otherwise identical, so an
   * index would silently follow whichever parameters the preset happens to
   * declare.
   */
  const durationBox = (page: Page) =>
    panel(page)
      .locator("div", { hasText: /^Duration/ })
      .last()
      .getByLabel(/^Value,/);

  const type = async (page: Page, text: string) => {
    const box = durationBox(page);
    await box.click();
    await box.fill(text);
    await box.press("Enter");
  };

  test("stores a value typed in seconds as canonical milliseconds", async ({
    page,
  }) => {
    await openWithEntrance(page);
    await type(page, "1.5s");

    // ⚠️ Milliseconds reach storage, never the unit. The runtime appends `"ms"`
    // itself, so a stored `1.5s` would resolve to `1.5sms` and animate nothing.
    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:1500");
    await expect
      .poll(() => optsOf(page, "#e2e-heading"))
      .not.toContain("1.5s");
  });

  test("keeps a typed value the slider cannot reach", async ({ page }) => {
    await openWithEntrance(page);
    // The duration slider stops at 2s. This is the complaint that started the
    // feature: 8s used to become 2s on the way in.
    await type(page, "8s");

    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:8000");
  });

  test("holds the typed ceiling, because past it a typo is likelier", async ({
    page,
  }) => {
    await openWithEntrance(page);
    await type(page, "999s");

    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:30000");
  });

  test("adjusts rather than replaces on a relative value", async ({ page }) => {
    await openWithEntrance(page);
    await type(page, "1s");
    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:1000");

    await type(page, "+500");
    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:1500");
  });

  test("refuses what it cannot read, leaving the value alone", async ({
    page,
  }) => {
    await openWithEntrance(page);
    await type(page, "1s");
    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:1000");

    // `2h` is a real duration and deliberately not one this accepts — a
    // one-hour entrance is a typo. Refusing beats inventing a number.
    await type(page, "2h");
    await expect.poll(() => optsOf(page, "#e2e-heading")).toContain("d:1000");
  });
});
