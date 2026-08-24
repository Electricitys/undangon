import { expect, test, type Page } from "@playwright/test";

/**
 * The constraint pad, against a real canvas.
 *
 * `constraints.test.ts` pins the maths — which declarations each mode produces, and
 * that every one round-trips back to the mode that wrote it, in both units. What is
 * left over is what only a browser has:
 *
 * - the **measurement**, which comes from two `getBoundingClientRect()` calls against
 *   an `offsetParent`, and is the one input the pure functions cannot supply;
 * - the **gate**, which reads computed style, because in this codebase `position`
 *   almost always arrives from a Tailwind class rather than the `#id` rule;
 * - and the **transition between modes**, where the failure this feature is most
 *   prone to lives: a stale counterpart edge, or a leftover `margin-inline`,
 *   silently turning one constraint into another.
 *
 * ⚠️ One of these assertions is a regression test rather than a feature test. A
 * stretch written in `%` reads back as a *scale*, because the unit is the only thing
 * separating those two modes — and centring writes `left: 0`, which is unitless, so
 * the unit resolver answered `%` and the next stretch came out proportional. The
 * unit tests had pinned `px` and never produced the collision. Hence
 * `AFTER stretch` asserting pixels specifically.
 *
 * `/testing-editor` is deliberate: the one route that runs the editor with no
 * session, record or database, so this depends on nothing the global setup seeds.
 */
test.describe("The constraint pad", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");
  const pad = (page: Page) => page.locator("[data-constraint-pad]");

  /** The `#id` rule at base — what the editor would publish, not computed style. */
  const rule = (page: Page) =>
    page.evaluate(() => {
      const frame = document.querySelector(
        "iframe.gjs-frame",
      ) as HTMLIFrameElement;
      const el = [...frame.contentDocument!.body.querySelectorAll("*")].find(
        (node) => (node as never as { __gjsv?: unknown }).__gjsv &&
          node.tagName === "H1",
      ) as never as { __gjsv: { model: Record<string, never> } };
      const cmp = el.__gjsv.model as never as {
        em?: never;
        opt?: { em?: never };
        collection?: { opt?: { em?: never } };
        getId: () => string;
      };
      const em = (cmp.em ??
        cmp.opt?.em ??
        cmp.collection?.opt?.em) as never as {
        Editor?: never;
        getEditor?: () => never;
      };
      const ed = (em.Editor ?? em.getEditor?.()) as never as {
        Css: {
          getIdRule: (
            id: string,
            o: { mediaText: string },
          ) => { getStyle: () => Record<string, string> } | undefined;
        };
      };
      return ed.Css.getIdRule(cmp.getId(), { mediaText: "" })?.getStyle() ?? {};
    });

  /** Positions the heading, which is what makes a constraint mean anything. */
  const position = (page: Page) =>
    page.evaluate(() => {
      const frame = document.querySelector(
        "iframe.gjs-frame",
      ) as HTMLIFrameElement;
      const el = [...frame.contentDocument!.body.querySelectorAll("*")].find(
        (node) => (node as never as { __gjsv?: unknown }).__gjsv &&
          node.tagName === "H1",
      ) as never as {
        __gjsv: { model: { addStyle: (s: Record<string, string>) => void } };
      };
      el.__gjsv.model.addStyle({
        position: "absolute",
        left: "10px",
        top: "5px",
      });
    });

  const open = async (page: Page) => {
    await page.goto("/testing-editor?fixture=template");
    const heading = canvas(page).locator("h1").first();
    await expect(heading).toBeAttached({ timeout: 60_000 });
    await heading.click();
    // Design groups are flat sections now — there is no accordion trigger to wait
    // for, and the panel is rendered as soon as a header is.
    await expect(
      page.locator(".gjs-custom-style-manager [data-style-header]").first(),
    ).toBeVisible();
  };

  const pick = async (page: Page, name: string) => {
    await pad(page).getByRole("tab", { name }).click();
    await expect(pad(page).getByRole("tab", { name })).toHaveAttribute(
      "data-state",
      "active",
    );
  };

  test("appears only once the element is positioned", async ({ page }) => {
    await open(page);
    // In normal flow there are no edges to pin to, so it offers nothing.
    await expect(pad(page)).toHaveCount(0);

    await position(page);
    await expect(pad(page)).toHaveCount(1);
  });

  test("reads the mode already in the declarations", async ({ page }) => {
    await open(page);
    await position(page);

    // `left: 10px; top: 5px` is a start pin on both axes.
    await expect(pad(page).getByRole("tab", { name: "Pin left" })).toHaveAttribute(
      "data-state",
      "active",
    );
    await expect(pad(page).getByRole("tab", { name: "Pin top" })).toHaveAttribute(
      "data-state",
      "active",
    );
    // Five modes per axis, two axes.
    await expect(pad(page).getByRole("tab")).toHaveCount(10);
  });

  test("writes a whole axis on every transition", async ({ page }) => {
    await open(page);
    await position(page);

    // start → end: the counterpart must be explicitly freed, or the box becomes a
    // stretch and silently changes width.
    await pick(page, "Pin right");
    expect(await rule(page)).toMatchObject({ left: "auto" });
    expect((await rule(page)).right).toBeTruthy();

    // → centre: the settled recipe, never a transform (ADR 0015).
    await pick(page, "Centre horizontally");
    expect(await rule(page)).toMatchObject({
      left: "0",
      right: "0",
      "margin-inline": "auto",
    });
    // `margin-inline: auto` only centres a box that has a size.
    expect((await rule(page)).width).toBeTruthy();

    // → stretch: the margin must be cleared, or the box stays centred.
    await pick(page, "Stretch horizontally");
    const stretched = await rule(page);
    expect(stretched["margin-inline"]).toBeUndefined();
    expect(stretched.width).toBe("auto");
    // ⚠️ Pixels, not percentages. See the file docblock.
    expect(stretched.left).toMatch(/px$/);
    expect(stretched.right).toMatch(/px$/);
  });

  test("leaves the other axis alone", async ({ page }) => {
    await open(page);
    await position(page);

    await pick(page, "Pin right");
    // The vertical axis was never touched.
    expect(await rule(page)).toMatchObject({ top: "5px" });
    await expect(pad(page).getByRole("tab", { name: "Pin top" })).toHaveAttribute(
      "data-state",
      "active",
    );
  });

  test("never freezes height on a vertical pin", async ({ page }) => {
    await open(page);
    await position(page);

    await pick(page, "Pin bottom");
    // A frozen height clips the longest plausible customer value.
    expect(await rule(page)).not.toHaveProperty("height");
  });
});
