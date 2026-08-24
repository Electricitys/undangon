import { expect, test, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";
import { styleGroupBody } from "./style-panel";

/**
 * Grouping, the pinned "used in this template" section, and the keyboard.
 *
 * `font-groups.test.ts` pins the arithmetic — which bucket a family lands in, what
 * order the buckets come in, where a header goes once a filter has thinned the
 * list. None of that is what breaks. What breaks is the part only a browser has:
 *
 * - base-ui's **index space**, which its arrow keys walk and which the group
 *   headers must stay out of — a header that took an index would break
 *   `aria-activedescendant` and let the highlight land on a heading;
 * - the **virtual window**, where a highlighted row 60 keystrokes down is not
 *   mounted at all unless something scrolls it into view;
 * - the **round trip**, because a pinned font only survives a reload if it reached
 *   `projectData.fontFamilies` and came back.
 *
 * ⚠️ These specs fetch the real Fontsource catalogue (the picker calls
 * `api.fontsource.org` from the browser), so they need network. The row previews
 * additionally want `apps/font-source` on :3003; without it every row falls back
 * to its skeleton, which still carries the family name — so these assertions hold
 * either way.
 */
test.describe("The font picker", () => {
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");

  const options = (page: Page) => page.locator('[data-slot="combobox-item"]');
  /**
   * By accessible name, not by text: a row's visible content is an `<img>` of the
   * family rendered in itself, so once the preview loads there is no text in it at
   * all. The name is what a screen reader gets and what `buildFontRows` composes.
   */
  const option = (page: Page, family: string) =>
    page.locator(`[data-slot="combobox-item"][aria-label^="${family}, "]`);
  const headers = (page: Page) =>
    page.locator('[data-slot="combobox-group-label"]');
  const highlighted = (page: Page) =>
    page.locator('[data-slot="combobox-item"][data-highlighted]');
  const input = (page: Page) => page.getByLabel("Font family");

  /**
   * The invitation editor, not the template one: this spec *saves*, and the
   * seeded template is shared with `free-position` and `selection-handle`.
   */
  const openEditor = async (page: Page) => {
    await page.goto(`/invitations/editor/${template.invitationSlug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    await canvas(page).locator("#e2e-heading").click();
    // ⚠️ Nothing to click: Design groups are flat sections and every field is on
    // screen from the first paint. Waiting for the section is the whole
    // preparation. `font-family` lives in **Text** — see `style-panel.ts`.
    await expect(styleGroupBody(page, "text")).toBeVisible();
  };

  const openPicker = async (page: Page) => {
    await input(page).click();
    // The catalogue is 2,000 families over the network on a cold cache.
    await expect(options(page).first()).toBeVisible({ timeout: 30_000 });
  };

  const pick = async (page: Page, family: string) => {
    await input(page).fill(family);
    await option(page, family).first().click();
  };

  test("groups the catalogue, starting at Sans serif", async ({ page }) => {
    await openEditor(page);
    await openPicker(page);

    // Nothing is used yet on a freshly seeded invitation, so the first header is
    // the first category rather than the pinned section.
    await expect(headers(page).first()).toContainText("Sans serif");
    await expect(headers(page).first()).toHaveAttribute(
      "role",
      "presentation",
    );
  });

  test("pins a font once it is used, and keeps it after a reload", async ({
    page,
  }) => {
    await openEditor(page);
    await openPicker(page);
    await pick(page, "Poppins");

    // Immediately: the plugin's registry fired, the field re-read it.
    await openPicker(page);
    await expect(headers(page).first()).toContainText("Used in this template");
    await expect(options(page).first()).toHaveAttribute(
      "aria-label",
      "Poppins, Used in this template",
    );
    // The one family that is pinned is not also listed under its category.
    await expect(option(page, "Poppins")).toHaveCount(1);

    await page.keyboard.press("Escape");
    // Save is the icon-only button beside the title.
    await page.locator("button:has(.lucide-cloud-check)").click();
    await expect(page.locator("button:has(.lucide-cloud-check)")).toBeVisible();

    // The round trip: registry -> project:get -> `fontFamilies` -> project:load.
    await openEditor(page);
    await openPicker(page);
    await expect(headers(page).first()).toContainText("Used in this template");
  });

  /**
   * Stepwise navigation. Base UI scrolls the highlighted option into view itself
   * — but only while that option is *mounted*, which in a virtual list means only
   * inside the overscan window. One row at a time never leaves it, so this passed
   * before `onItemHighlighted` was wired too; it is here because it is what makes
   * the wrap-around case below a fix rather than a regression.
   */
  test("keeps the highlighted option on screen far down the list", async ({
    page,
  }) => {
    await openEditor(page);
    await openPicker(page);

    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press("ArrowDown");
    }

    await expect(highlighted(page)).toHaveCount(1);
    await expect(highlighted(page)).toBeInViewport();
    // Still an option, never a heading: headers carry no index and no id, so
    // there is nothing for the highlight to land on.
    await expect(highlighted(page)).toHaveAttribute("data-item-index", /\d+/);
    await expect(
      page.locator('[data-slot="combobox-group-label"][data-highlighted]'),
    ).toHaveCount(0);
  });

  test("announces the result count as the query narrows", async ({ page }) => {
    await openEditor(page);
    await openPicker(page);

    const status = page.getByTestId("font-picker-status");
    await expect(status).toHaveText(/^\d{3,} fonts$/);

    await input(page).fill("poppins");
    await expect(status).toHaveText(/^([1-9]|1\d) fonts?$/);

    // Silent when empty: base-ui's own Empty region announces that, and two live
    // regions saying it at once is worse than one.
    await input(page).fill("qqqqqqq");
    await expect(status).toHaveText("");
    await expect(page.locator('[data-slot="combobox-empty"]')).toHaveText(
      "No font found.",
    );
  });

  /**
   * ⚠️ The keyboard case that was actually broken.
   *
   * ArrowUp from the first option wraps to the **last** — 2,000 rows away and
   * nowhere near the overscan window, so there was no element for Base UI to
   * scroll to and nothing rendered at all: a keyboard user asking for the end of
   * the list got no visible highlight and no way to see where they were. Measured
   * both ways against this spec — it fails with `onItemHighlighted` unwired and
   * passes with it.
   */
  test("wraps to the last option, and scrolls to it", async ({ page }) => {
    await openEditor(page);
    await openPicker(page);

    await page.keyboard.press("ArrowUp");

    await expect(highlighted(page)).toHaveCount(1);
    await expect(highlighted(page)).toBeInViewport();
  });
});
