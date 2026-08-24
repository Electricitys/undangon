import { expect, test, type Page } from "@playwright/test";
import { fixtures } from "./fixtures";
import { styleGroupBody } from "./style-panel";

/**
 * The dresscode palette on a published page.
 *
 * ## Why this needs a browser
 *
 * `plugins/Dresscode/dresscode.test.ts` already proves the markup headlessly, and that
 * is the same `renderProjectData` a published page runs. Two things it cannot prove:
 *
 * - that the browser **paints** what the markup says. A swatch's colour is an inline
 *   `background-color` computed by `getAttrToHTML`, and a stray utility class or a
 *   rule of higher specificity would beat it — visible only in computed style.
 * - that it survives with **JavaScript off**. The colour is computed at render time,
 *   never by a script ([ADR 0037]), and that is the claim worth checking rather than
 *   asserting.
 *
 * The colour is a `data-srg-style-*` attribute resolver hoisted into a declaration by
 * `renderProjectData`, so nothing has to be registered for a page to carry it — that
 * half is pinned headlessly with `plugins: []`.
 */
test.describe("The dresscode palette", () => {
  const dresscode = fixtures().dresscode;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("publishes one swatch per row, each with its own colour", async ({
    page,
  }) => {
    const response = await page.goto(`/i/${dresscode.slug}`);
    expect(response?.status()).toBe(200);

    const swatches = page.locator(".srg-swatch");
    await expect(swatches).toHaveCount(dresscode.colours.length);

    // Per row, in order — the property no other channel could deliver. A style
    // binding would have put one colour on all three.
    for (const [index, colour] of dresscode.colours.entries()) {
      await expect(swatches.nth(index)).toHaveAttribute(
        "style",
        `background-color:${colour}`,
      );
    }

    // And the names, which is what keeps the section readable if a colour is blank.
    await expect(page.getByText("Sage")).toBeVisible();
    await expect(page.getByText("Dusty rose")).toBeVisible();

    // No binding token reached the page.
    const html = await page.content();
    expect(html).not.toContain("content.values");
  });

  test("the swatches are really painted, not merely present", async ({
    page,
  }) => {
    await page.goto(`/i/${dresscode.slug}`);

    // Computed style, not the attribute: the difference between "the declaration is
    // in the markup" and "the browser painted it". A utility class or a rule of
    // higher specificity beating the inline value would fail here and nowhere else.
    const painted = await page
      .locator(".srg-swatch")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);

    // rgb(138, 154, 91) === #8a9a5b
    expect(painted.replace(/\s/g, "")).toBe("rgb(138,154,91)");
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    /**
     * The assertion this whole file exists for. Every other section block on the
     * platform needs `production` in its `environments`; this one does not, and this
     * is the proof rather than the intention.
     */
    test("shows the same colours", async ({ page }) => {
      const response = await page.goto(`/i/${dresscode.slug}`);
      expect(response?.status()).toBe(200);

      const swatches = page.locator(".srg-swatch");
      await expect(swatches).toHaveCount(dresscode.colours.length);

      for (const [index, colour] of dresscode.colours.entries()) {
        const painted = await swatches
          .nth(index)
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(painted).not.toBe("rgba(0, 0, 0, 0)");
        await expect(swatches.nth(index)).toHaveAttribute(
          "style",
          `background-color:${colour}`,
        );
      }
    });
  });
});

/**
 * The canvas half, which is a different code path from everything above.
 *
 * A published page gets its colour from the model (`getAttrToHTML`). The canvas gets
 * it from the **view**: the base `updateAttributes` begins with `__clearAttributes()`
 * and rebuilds from `model.getAttributes()`, which knows nothing about a style the
 * type computes, so the view re-asserts it afterwards.
 *
 * A published page gets its colour from `renderProjectData`'s `attributes` callback.
 * The canvas gets it from `plugins/BoundStyles`, which repaints on a **deferred**
 * microtask — measured, one collection re-resolve fires six `change:attributes`, two
 * of them after the event, and each runs `__clearAttributes()`, so a synchronous
 * write is wiped. The id assertions below are what prove the element still carries
 * the editor's own attributes, without which a designer's `#id` rules would stop
 * applying on the canvas.
 */
test.describe("The dresscode palette on the canvas", () => {
  const dresscode = fixtures().dresscode;

  test("paints each swatch in the editor, per row", async ({ page }) => {
    await page.goto(`/invitations/editor/${dresscode.slug}`);

    const canvas = page.frameLocator("iframe.gjs-frame");
    const swatches = canvas.locator(".srg-swatch");
    await expect(swatches.first()).toBeAttached({ timeout: 60_000 });
    await expect(swatches).toHaveCount(dresscode.colours.length);

    for (const [index, colour] of dresscode.colours.entries()) {
      // What proves the view *composed* rather than replaced: the editor's own
      // attributes are still on the element. Without them a designer's `#id` rules
      // stop applying in the canvas.
      await expect(swatches.nth(index)).toHaveAttribute("id", /.+/);
      await expect(swatches.nth(index)).toHaveAttribute("data-gjs-type", /.+/);

      const painted = await swatches
        .nth(index)
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      // Compared as computed values so the assertion is about paint, not markup.
      const expected = await page.evaluate((hex) => {
        const probe = document.createElement("div");
        probe.style.backgroundColor = hex;
        document.body.appendChild(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      }, colour);
      expect(painted).toBe(expected);
    }
  });

  /**
   * The regression the composition exists for: select a swatch, which is what makes
   * GrapesJS re-render its attributes, and the colour must survive.
   */
  test("keeps the colour after the swatch is selected", async ({ page }) => {
    await page.goto(`/invitations/editor/${dresscode.slug}`);

    const canvas = page.frameLocator("iframe.gjs-frame");
    const first = canvas.locator(".srg-swatch").first();
    await expect(first).toBeAttached({ timeout: 60_000 });

    await first.click();
    await expect(canvas.locator(".gjs-selected")).toHaveCount(1);

    const painted = await first.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(painted).not.toBe("rgba(0, 0, 0, 0)");
  });
});

/**
 * Binding a style to a repeat's column, from the Style panel — the journey this
 * feature exists for.
 *
 * Nothing headless can assert it: it is a designer selecting an element inside a
 * repeat row, opening `background-color`, and picking a column from a menu whose
 * contents are derived from the selection's *ancestors*. And the property that makes
 * it worth having — every row painting its **own** value from one binding — is only
 * visible with three rows on screen at once.
 */
test.describe("Binding background-color to a repeat column", () => {
  const dresscode = fixtures().dresscode;

  const openDecorations = async (page: import("@playwright/test").Page) => {
    await page.goto(`/invitations/editor/${dresscode.slug}`);
    const canvas = page.frameLocator("iframe.gjs-frame");
    const swatches = canvas.locator(".srg-swatch");
    await expect(swatches.first()).toBeAttached({ timeout: 60_000 });

    await swatches.first().click();
    // ⚠️ Nothing to click: Design groups are flat sections. `background-color` is
    // in **Fill** — see `style-panel.ts`.
    await expect(styleGroupBody(page, "fill")).toBeVisible();
    return swatches;
  };

  const painted = (swatch: import("@playwright/test").Locator) =>
    swatch.evaluate((el) => getComputedStyle(el).backgroundColor);

  test("shows the seeded binding, and which column it came from", async ({
    page,
  }) => {
    await openDecorations(page);

    // The panel reads the attribute channel: a bound property renders as a binding,
    // never as its colour input — an input would show the *resolved* value and the
    // first keystroke would write a plain string over the resolver.
    await expect(page.getByTitle("Bound to colour")).toBeVisible();
    // And the field says which repeat, since a bare column name does not.
    //
    // ⚠️ Asked for **inside the Fill group**, not as the panel's first input. Design
    // mode puts Position first, so `.first()` finds its `Left` box and reads empty —
    // see `style-panel.ts`.
    await expect(
      styleGroupBody(page, "fill").locator("input").first(),
    ).toHaveValue("Dresscode · colour");
  });

  test("unbinds and re-binds, and every row keeps its own colour", async ({
    page,
  }) => {
    const swatches = await openDecorations(page);
    const before = await painted(swatches.first());
    expect(before).not.toBe("rgba(0, 0, 0, 0)");

    // --- clear ------------------------------------------------------------
    await page.getByTitle("Bound to colour").click();
    await page.getByRole("menuitem", { name: "Remove binding" }).click();

    for (const index of [0, 1, 2]) {
      await expect
        .poll(() => painted(swatches.nth(index)))
        .toBe("rgba(0, 0, 0, 0)");
    }

    // --- and bind it again, from the repeat tier ---------------------------
    // ⚠️ Wait for the previous menu to be *gone* before clicking the trigger again.
    // Radix keeps dismissing for a beat after the item is chosen, and a click that
    // lands in that window opens nothing at all — measured: no menu, no error.
    await expect(page.locator('[role="menu"]')).toHaveCount(0);
    /*
      ⚠️ Scoped to **Fill**, not `.first()` in the page. Every Design group is open
      now, so the panel shows a bind button for every colour field it has — Text's
      `color` comes first in the DOM, and `.first()` quietly rebound *that* while
      the swatches stayed transparent and the failure pointed at the swatches.
      Third time this exact trap has bitten: never reach into the panel by order.
    */
    await styleGroupBody(page, "fill")
      .getByTitle("Bind to a data source")
      .first()
      .click();

    // The tier only exists because the selection sits inside a repeat — the menu is
    // built from its **ancestors**, which is why the hook listens to
    // `component:selected` and not to data events alone.
    const column = page.getByRole("menuitem", { name: /Warna/ });
    await expect(column).toBeVisible();
    await expect(page.getByText("This repeat · Dresscode")).toBeVisible();
    await column.click();

    /**
     * The whole point, in one loop: **one** binding, three different colours. A style
     * binding would have written a single `#id` rule and painted all three the same —
     * measured, whichever row resolved last.
     */
    const after: string[] = [];
    for (const index of [0, 1, 2]) {
      await expect
        .poll(() => painted(swatches.nth(index)))
        .not.toBe("rgba(0, 0, 0, 0)");
      after.push(await painted(swatches.nth(index)));
    }

    expect(new Set(after).size).toBe(3);
    expect(after[0]).toBe(before);
  });
});

/**
 * The same binding on a different property and a different element type, because
 * nothing about the channel is specific to a swatch.
 *
 * The colour's *name* is an ordinary `text` component, and `color` lives in a
 * different sector from `background-color` — so this exercises the `canRef`
 * derivation (`prop.getType() === "color"`) and the per-row paint on a node that
 * carries bound `content` as well as a bound style.
 */
test.describe("Binding a text colour to the same column", () => {
  const dresscode = fixtures().dresscode;

  test("paints each row's name in that row's colour", async ({ page }) => {
    await page.goto(`/invitations/editor/${dresscode.slug}`);
    const canvas = page.frameLocator("iframe.gjs-frame");
    const names = canvas.locator('[data-dresscode="name"]');
    await expect(names.first()).toBeAttached({ timeout: 60_000 });

    await names.first().click();
    // ⚠️ Nothing to click; `color` is in **Text** — see `style-panel.ts`.
    await expect(styleGroupBody(page, "text")).toBeVisible();

    await expect(page.locator('[role="menu"]')).toHaveCount(0);
    await page.getByTitle("Bind to a data source").first().click();

    const column = page.getByRole("menuitem", { name: /Warna/ });
    await expect(column).toBeVisible();
    await column.click();

    const painted: string[] = [];
    for (const index of [0, 1, 2]) {
      await expect
        .poll(() => names.nth(index).evaluate((el) => getComputedStyle(el).color))
        .not.toBe("rgb(0, 0, 0)");
      painted.push(
        await names.nth(index).evaluate((el) => getComputedStyle(el).color),
      );
    }

    // One binding, three colours — on a `text`, and alongside its bound content.
    expect(new Set(painted).size).toBe(3);
  });
});
