import { expect, test, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * The Layers row and the keymap gate.
 *
 * Every editor shortcut is gated on GrapesJS' `Canvas.isInputFocused()`, which
 * exempts `['body', ...notTextable]` and nothing else. The Layers row is
 * focusable so F2/Enter have somewhere to land, and a `<div tabindex>` is not on
 * that list — so clicking a row's **label** silently killed Delete, ⌘D, undo,
 * redo, copy and paste, while clicking the same row's **gutter** left focus on
 * `<body>` and worked fine. `keymap-gate.test.ts` pins the rule in a unit; only a
 * browser can show that a click on this particular pixel produces that focus.
 *
 * ⚠️ Playwright drives keys over CDP, so this can assert that ⌘D duplicates but
 * never that Chrome did not also bookmark — `general.test.ts` records that limit.
 */
test.describe("Layers row shortcuts", () => {
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");
  const rows = (page: Page) => page.locator("[data-layer-item]");
  /** The label strip: what a designer clicks, and what breaks. */
  const label = (page: Page, index: number) =>
    rows(page).nth(index).locator('[data-slot="item-title"]');
  /** The caret + type-icon column, outside the focusable row. */
  const gutter = (page: Page, index: number) =>
    page.locator('[data-slot="item-media"]').nth(index);

  /** Row indices once the tree is open: Body ▸ Div ▸ [`#e2e-heading`, `#e2e-px`]. */
  const HEADING = 2;
  const PX = 3;

  const openLayers = async (page: Page) => {
    await page.goto(`/invitations/editor/${template.invitationSlug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    // The rail is icon-only; the name comes from the `aria-label` this change added.
    await page.getByRole("button", { name: "Layers" }).click();
    await expect(rows(page).first()).toBeVisible({ timeout: 15_000 });
    // Two clicks on the gutter: the wrapper, then the frame it holds. Clicking
    // the gutter is also the gesture that never took focus — see the test below.
    await gutter(page, 0).click();
    await gutter(page, 1).click();
    await expect(rows(page)).toHaveCount(4);
  };

  test("Delete removes the component after clicking the row's label", async ({
    page,
  }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    // Focus is now the row itself — the state that used to swallow every keymap.
    await expect(rows(page).nth(HEADING)).toBeFocused();

    await page.keyboard.press("Delete");
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(0);
  });

  test("⌘D duplicates after clicking the row's label", async ({ page }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    await page.keyboard.press("ControlOrMeta+d");

    // ⚠️ Asserted in the canvas *and* the tree: the capture-phase claim on ⌘D
    // means this shortcut always reached `preventDefault`, so the only visible
    // symptom of the gate refusing it was that nothing happened at all.
    await expect(canvas(page).locator("h1")).toHaveCount(2);
    await expect(rows(page)).toHaveCount(5);
  });

  test("still works from the gutter, which never took focus", async ({
    page,
  }) => {
    await openLayers(page);

    // Select in the canvas, then click the gutter: focus stays on `<body>`, so
    // this is the path that worked by accident. It must keep working.
    await canvas(page).locator("#e2e-heading").click();
    await gutter(page, HEADING).click();

    await page.keyboard.press("Delete");
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(0);
  });

  test("works from the eye toggle, whose focus lands on the row", async ({
    page,
  }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    // Now a real <button>, which GrapesJS' own exemption list covers. As a
    // `<div>` its click delegated focus to the row and killed the shortcut.
    // Scoped to the row and matched by either label: hiding flips the button
    // from "Hide layer" to "Show layer", so a name-indexed locator would come
    // back pointing at a different row's eye.
    const eye = rows(page)
      .nth(HEADING)
      .getByRole("button", { name: /^(Hide|Show) layer$/ });
    await eye.click();
    await expect(eye).toBeFocused();

    await page.keyboard.press("Delete");
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(0);
  });

  /**
   * The safety property. The gate uses `matches`, not `closest`, so the rename
   * box inside a marked row is still judged on its own — if that ever inverted,
   * a Backspace while naming a layer would delete the layer.
   */
  test("Backspace while renaming edits the name and deletes nothing", async ({
    page,
  }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    await page.keyboard.press("F2");
    const input = rows(page).nth(HEADING).locator("input");
    await expect(input).toBeFocused();

    await input.fill("Bride photo");
    await page.keyboard.press("Backspace");

    await expect(input).toHaveValue("Bride phot");
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(1);

    await page.keyboard.press("Escape");
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(1);
  });

  /**
   * The other half of the design: the row is transparent only while it *is* the
   * selection. Focus without selection — how a keyboard arrives — must not let
   * Backspace delete whatever is highlighted somewhere else.
   */
  test("a focused row that is not selected deletes nothing", async ({
    page,
  }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(1);

    // Focus, not click: the row for `#e2e-px`, while `#e2e-heading` is selected.
    await rows(page).nth(PX).focus();
    await page.keyboard.press("Backspace");

    await expect(canvas(page).locator("#e2e-heading")).toHaveCount(1);
    await expect(canvas(page).locator("#e2e-px")).toHaveCount(1);
  });

  test("the row's controls are reachable by keyboard", async ({ page }) => {
    await openLayers(page);

    await label(page, HEADING).click();
    await page.keyboard.press("Tab");

    // Was a <div> with no role and no tabIndex — mouse-only.
    await expect(
      page.getByRole("button", { name: "Rename layer" }).nth(HEADING),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(rows(page).nth(HEADING).locator("input")).toBeFocused();
  });
});
