import { expect, test, type Page } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The Layers panel's layout: rows that do not wrap, a tree that scrolls sideways,
 * and a panel edge you can drag.
 *
 * A separate file from `layers-hotkeys.e2e.spec.ts` on purpose — that one is about
 * the keymap gate and reads as one argument end to end. Everything here is geometry,
 * and none of it is observable outside a browser: a wrapped row, a scrollWidth, a
 * clamp, a width that survives a reload.
 *
 * The bug that prompted it: a row seven levels deep had its label sitting *below*
 * its own gutter. `Item`'s base variant carries `flex-wrap`, and with no `min-w-0`
 * between the row and its label there was nothing able to shrink, so the flex line
 * broke instead.
 */
test.describe("The Layers panel", () => {
  const dresscode = fixtures().dresscode;

  const panelWidth = (page: Page) =>
    page.locator(".gjs-left-sidebar").evaluate((el) => el.getBoundingClientRect().width);

  /**
   * ⚠️ Waits for a **specific** settled width, not merely a plausible one.
   *
   * The panel animates open from `w-0`, so any reading taken too early is a
   * meaningless intermediate. Two drafts of this file failed on exactly that: one
   * measured 52px and one took 251px as its baseline, then reported the correct
   * `-16` result as a mismatch. Naming the expected width is what makes the wait
   * deterministic.
   */
  const openLayers = async (page: Page, expectedWidth = 300) => {
    await page.goto(`/invitations/editor/${dresscode.slug}`);
    await expect(
      page.frameLocator("iframe.gjs-frame").locator(".srg-swatch").first(),
    ).toBeAttached({ timeout: 60_000 });

    await page.locator('[data-slot="sidebar-menu-button"]:has(.lucide-layers)').click();
    await expect(page.locator("[data-layer-item]").first()).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(() => panelWidth(page)).toBe(expectedWidth);
  };

  /** Expands top-down, once per row, so nothing toggles back shut. */
  const expandAll = async (page: Page) => {
    const rows = page.locator("[data-layer-item]");
    for (let i = 0; i < 40; i += 1) {
      const gutters = page.locator('[data-slot="item-media"]');
      if (i >= (await gutters.count())) break;
      const before = await rows.count();
      await gutters.nth(i).click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(80);
      if ((await rows.count()) < before) await gutters.nth(i).click().catch(() => {});
    }
    return rows;
  };

  /**
   * The machine-checkable form of "it did not wrap": the gutter and the content
   * share a top edge. On a wrapped row the content is a whole line below it.
   */
  const wrappedRows = (page: Page) =>
    page.locator('[data-slot="item"]').evaluateAll(
      (items) =>
        items.filter((item) => {
          const media = item.querySelector('[data-slot="item-media"]');
          const content = item.querySelector('[data-slot="item-content"]');
          if (!media || !content) return false;
          return (
            Math.abs(
              media.getBoundingClientRect().top -
                content.getBoundingClientRect().top,
            ) >= 1
          );
        }).length,
    );

  /**
   * Reproduces the reported row: a deep one whose name is longer than the panel.
   *
   * ⚠️ The long name is **required**, not decoration. This fixture's tree is only
   * five levels deep with short names, so it fits 300px and no assertion about
   * wrapping bites without it — verified by reverting the fix and watching the
   * check still pass.
   */
  const nameDeepestRowLong = async (page: Page) => {
    const rows = page.locator("[data-layer-item]");
    const deepest = rows.nth((await rows.count()) - 1);
    await deepest.click();
    await page.keyboard.press("F2");
    const input = deepest.locator("input");
    await expect(input).toBeFocused();
    await input.fill("Repeat: Dresscode Color palette row");
    await page.keyboard.press("Enter");
    await expect(input).toHaveCount(0);
  };

  test("keeps every row on one line, however deep", async ({ page }) => {
    await openLayers(page);
    const rows = await expandAll(page);
    expect(await rows.count()).toBeGreaterThan(5);

    await nameDeepestRowLong(page);

    // The label grows past the panel and the row grows with it, rather than
    // folding the label underneath its own gutter.
    expect(await wrappedRows(page)).toBe(0);
  });

  test("scrolls sideways rather than clipping a long name", async ({ page }) => {
    await openLayers(page);
    await expandAll(page);

    const viewport = page.locator('[data-slot="scroll-area-viewport"]').first();
    const horizontal = page.locator(
      '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
    );

    await nameDeepestRowLong(page);

    await expect
      .poll(() => viewport.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeGreaterThan(0);
    await expect(horizontal).toHaveCount(1);

    // And still one line: the row grew wider, it did not fold.
    expect(await wrappedRows(page)).toBe(0);
  });

  test.describe("the resizable edge", () => {
    /** Re-reads the handle every time: it moves with the edge it drags. */
    const drag = async (page: Page, dx: number) => {
      const handle = page.getByRole("separator", { name: "Resize the left panel" });
      const box = (await handle.boundingBox())!;
      const y = box.y + Math.min(200, box.height / 2);
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + dx, y, { steps: 10 });
      await page.mouse.up();
    };

    test("drags, clamps at both ends, and survives a reload", async ({ page }) => {
      await openLayers(page);
      expect(await panelWidth(page)).toBe(300);

      await drag(page, 140);
      await expect.poll(() => panelWidth(page)).toBe(440);

      await drag(page, -400);
      await expect.poll(() => panelWidth(page)).toBe(240);

      await drag(page, 900);
      await expect.poll(() => panelWidth(page)).toBe(560);

      await drag(page, -180);
      await expect.poll(() => panelWidth(page)).toBe(380);

      await page.reload();
      // The width the drag left, restored from storage rather than defaulted.
      await openLayers(page, 380);
    });

    test("moves from the keyboard", async ({ page }) => {
      await openLayers(page);
      const before = await panelWidth(page);
      expect(before).toBe(300);

      const handle = page.getByRole("separator", { name: "Resize the left panel" });
      await handle.focus();
      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => panelWidth(page)).toBe(before - 16);

      await page.keyboard.press("Home");
      await expect.poll(() => panelWidth(page)).toBe(240);
      await page.keyboard.press("End");
      await expect.poll(() => panelWidth(page)).toBe(560);
    });

    /**
     * ⚠️ The trap this design had to avoid: an inline `style={{ width }}` beats
     * `data-[selected=false]:w-0`, so a resized panel would refuse to collapse. The
     * width is applied only while a panel is open.
     */
    test("still collapses to nothing when the rail is toggled off", async ({
      page,
    }) => {
      await openLayers(page);
      await drag(page, 120);
      await expect.poll(() => panelWidth(page)).toBeGreaterThan(300);

      await page.locator('[data-slot="sidebar-menu-button"]:has(.lucide-layers)').click();
      await expect.poll(() => panelWidth(page)).toBe(0);
    });
  });
});
