import { expect, test, type Page } from "@playwright/test";
import { styleGroupBody } from "./style-panel";

/**
 * Which sectors the Style panel actually shows.
 *
 * ⚠️ **This cannot be a unit test, and the attempt to make one is the reason this
 * file exists.** `Property.isVisible` skips its `requires` branch entirely when
 * called without a `sectors` argument, which is what happens when there is no
 * Style Manager *view* — so a headless editor reports every sector visible
 * whatever the configuration. A vitest guard written for the Flex fix passed
 * against the **unfixed** config and was deleted as worthless. See
 * `docs/RISKS.md {#visibility-needs-e2e}`.
 *
 * The fault being guarded: `PropertyFactory` gives its flex properties
 * `requires: { display: ['flex'] }`, and that condition resolves against the
 * `display` *Property's* stored value — the element's own `#id` rule, never
 * computed style. Layout here comes from Tailwind utility classes, so `display`
 * holds `''` on a container laying out as flex perfectly well, and the whole
 * sector went unrendered. Ten declared properties a designer could never reach.
 *
 * `/testing-editor` is deliberate: it is the one route that runs the editor with
 * no session, no record and no database (`docs/architecture.md`), so this spec
 * depends on nothing the global setup seeds.
 */
test.describe("The Style panel's sectors", () => {
  /**
   * Signed out, on purpose. The suite default is a seeded customer session, and
   * this route wants none — opting out is what keeps this spec runnable without
   * the seeded fixtures, which is the whole reason for using `/testing-editor`.
   */
  test.use({ storageState: { cookies: [], origins: [] } });

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");

  const sectorHeaders = (page: Page) =>
    page.locator(
      '.gjs-custom-style-manager [data-slot="accordion-trigger"]',
    );

  /**
   * Opens the standalone editor, selects the fixture heading, and switches the
   * Style panel to its **CSS** arrangement.
   *
   * The mode switch is required, not incidental: the panel now opens in *Design*
   * mode, whose groups are an arrangement over these properties rather than the
   * sectors themselves. Sector visibility is a CSS-mode claim, so this asks for
   * that view explicitly.
   */
  const selectHeading = async (page: Page) => {
    await page.goto("/testing-editor?fixture=template");
    const heading = canvas(page).locator("h1").first();
    await expect(heading).toBeAttached({ timeout: 60_000 });
    await heading.click();
    /*
      ⚠️ Waits on the **mode switcher**, which is the one thing present in both
      arrangements — and is what this is about to click anyway.

      Waiting on a Design section header instead looked equivalent and was not: the
      chosen mode is remembered in `localStorage`, so a run that arrives already in
      CSS mode renders accordion sectors and no Design header ever appears. That
      passed in isolation and failed in the full suite, which is the signature of a
      wait coupled to state it does not control.
    */
    const cssTab = page
      .locator(".gjs-custom-style-manager")
      .getByRole("tab", { name: "CSS" });
    await expect(cssTab).toBeVisible();
    await cssTab.click();
    await expect(sectorHeaders(page).first()).toHaveText("General");
  };

  test("shows all six sectors, Flex among them", async ({ page }) => {
    await selectHeading(page);

    // Before the `requires: undefined` override this returned five names with
    // "Flex" absent — for every element, in every state.
    await expect(sectorHeaders(page)).toHaveText([
      "General",
      "Flex",
      "Dimension",
      "Typography",
      "Decorations",
      "Extra",
    ]);
  });

  test("offers the flex properties, including gap", async ({ page }) => {
    await selectHeading(page);

    await sectorHeaders(page).filter({ hasText: "Flex" }).click();

    const flexPanel = page
      .locator('.gjs-custom-style-manager [data-slot="accordion-item"]')
      .filter({ hasText: "Flex" })
      .locator('[data-slot="accordion-content"]');

    // `gap` is the one property here GrapesJS' PropertyFactory has no definition
    // for, so it is declared in full — a bare string would render untyped.
    await expect(flexPanel.getByText("Gap", { exact: true })).toBeVisible();
    await expect(
      flexPanel.getByText("Justify content", { exact: true }),
    ).toBeVisible();
    await expect(
      flexPanel.getByText("Align items", { exact: true }),
    ).toBeVisible();
  });
});

/**
 * The two panel arrangements, and the width the inspector remembers.
 *
 * ⚠️ **These assertions belong in a browser for a specific reason.** Geometry and
 * `localStorage` round-trips are exactly what a headless render cannot answer, and
 * the manual measurement of this feature was actively misleading: with the browser
 * pane not compositing, CSS transitions freeze mid-flight, so every `getComputedStyle`
 * width read back a paused animation frame rather than a settled value. Playwright
 * waits for stability, which is the whole point of asserting it here.
 */
test.describe("The Style panel's arrangements", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");
  const panel = (page: Page) => page.locator(".gjs-custom-style-manager");
  /** Design groups are flat sections; CSS sectors are still accordion triggers. */
  const groupHeaders = (page: Page) =>
    panel(page).locator("[data-style-header]");
  const sectorHeaders = (page: Page) =>
    panel(page).locator('[data-slot="accordion-trigger"]');
  const inspector = (page: Page) => page.locator(".gjs-right-sidebar");

  const openWithHeadingSelected = async (page: Page) => {
    await page.goto("/testing-editor?fixture=template");
    const heading = canvas(page).locator("h1").first();
    await expect(heading).toBeAttached({ timeout: 60_000 });
    await heading.click();
    await expect(groupHeaders(page).first()).toBeVisible();
  };

  test("opens in Design mode, grouped the way a design tool groups", async ({
    page,
  }) => {
    await openWithHeadingSelected(page);

    await expect(
      panel(page).getByRole("tab", { name: "Design" }),
    ).toHaveAttribute("data-state", "active");

    await expect(groupHeaders(page)).toHaveText([
      "Position",
      "Size",
      "Auto layout",
      "In its parent",
      "Text",
      "Fill",
      "Stroke",
      "Effects",
      "More",
    ]);
  });

  /**
   * Replaces a guard for a bug that can no longer occur.
   *
   * That test asserted `aria-expanded` on Position and Size, because Radix reads
   * `defaultValue` once and on the accordion's first mount `StylesProvider` had no
   * sectors yet — so every group opened collapsed. Design mode has no accordion any
   * more, so the failure mode is gone and the assertion with it. What matters now is
   * the property it was really protecting: **a drag has fields to land in without
   * anyone clicking first.**
   */
  test("shows every group's fields with no interaction at all", async ({
    page,
  }) => {
    await openWithHeadingSelected(page);

    for (const id of ["position", "size", "text", "fill"]) {
      await expect(styleGroupBody(page, id)).toBeVisible();
    }

    // The two a drag writes, reachable immediately and by name rather than by
    // position in the panel.
    await expect(
      styleGroupBody(page, "position").getByLabel("Left", { exact: true }),
    ).toBeVisible();
    // `exact`, because "Width" is a prefix of "Max width".
    await expect(
      styleGroupBody(page, "size").getByLabel("Width", { exact: true }),
    ).toBeVisible();
  });

  /**
   * ⚠️ The compact arrangement drops the text label above a field whose control
   * already carries a glyph — so the glyph had better not be the accessible name.
   * Nothing in this panel had one before; this is the assertion that keeps it.
   */
  test("names its glyph-only fields for a screen reader", async ({ page }) => {
    await openWithHeadingSelected(page);

    const position = styleGroupBody(page, "position");
    for (const name of ["Left", "Top", "Right", "Bottom"]) {
      await expect(position.getByLabel(name, { exact: true })).toBeVisible();
    }
    // And the glyph itself stays decorative rather than becoming the name.
    await expect(position.getByText("L", { exact: true })).toHaveAttribute(
      "role",
      "presentation",
    );
  });

  test("switches to the CSS sector list and remembers the choice", async ({
    page,
  }) => {
    await openWithHeadingSelected(page);

    await panel(page).getByRole("tab", { name: "CSS" }).click();

    await expect(sectorHeaders(page)).toHaveText([
      "General",
      "Flex",
      "Dimension",
      "Typography",
      "Decorations",
      "Extra",
    ]);

    await page.reload();
    const heading = canvas(page).locator("h1").first();
    await expect(heading).toBeAttached({ timeout: 60_000 });
    await heading.click();

    await expect(panel(page).getByRole("tab", { name: "CSS" })).toHaveAttribute(
      "data-state",
      "active",
    );
    await expect(sectorHeaders(page).first()).toHaveText("General");
  });

  test("remembers the inspector width across a reload", async ({ page }) => {
    await openWithHeadingSelected(page);

    // 280 is `max-w-70`, the hard-coded width this panel had before it could be
    // resized — so nothing moves for anyone who never drags it.
    await expect(inspector(page)).toHaveCSS("width", "280px");

    const separator = inspector(page).getByRole("separator", {
      name: "Resize the inspector",
    });
    await separator.focus();
    // ArrowLeft moves the *divider* left, which widens a right-hand panel.
    await separator.press("ArrowLeft");
    await expect(inspector(page)).toHaveCSS("width", "296px");

    await page.reload();
    await expect(inspector(page)).toHaveCSS("width", "296px");
  });

  test("holds the inspector inside its bounds", async ({ page }) => {
    await openWithHeadingSelected(page);

    const separator = inspector(page).getByRole("separator", {
      name: "Resize the inspector",
    });
    await separator.focus();

    await separator.press("End");
    await expect(inspector(page)).toHaveCSS("width", "480px");

    await separator.press("Home");
    await expect(inspector(page)).toHaveCSS("width", "260px");

    // At the floor, moving the divider right cannot shrink it further.
    await separator.press("ArrowRight");
    await expect(inspector(page)).toHaveCSS("width", "260px");
  });
});
