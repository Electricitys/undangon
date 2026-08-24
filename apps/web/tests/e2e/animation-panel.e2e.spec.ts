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

/**
 * The stagger control, on a plain container.
 *
 * The runtime has always staggered any container's animated descendants; this
 * covers the half that was missing — the panel offering it, and the editor
 * showing what it will do ([ADR 0046]).
 */
test.describe("The Animation panel's stagger", () => {
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;
  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");
  const panel = (page: Page) => page.locator(".gjs-custom-animation-manager");

  /**
   * Gives two siblings an entrance, so their parent owns a staggerable group.
   *
   * ⚠️ Written through the **component model**, not onto the DOM. Setting the
   * attributes on the element directly looked equivalent and was not: selecting
   * anything makes GrapesJS re-render the component from its model, which wiped
   * them. That passed in isolation and failed in the file — the timing of the
   * re-render was the only difference.
   */
  const seedTwoEntrances = (page: Page) =>
    page.evaluate(() => {
      const frame = document.querySelector(
        "iframe.gjs-frame",
      ) as HTMLIFrameElement;
      const doc = frame.contentDocument!;

      for (const id of ["#e2e-heading", "#e2e-px"]) {
        const el = doc.querySelector(id) as never as {
          __gjsv?: { model?: { addAttributes: (a: unknown) => void } };
        };
        el.__gjsv?.model?.addAttributes({
          "data-anim-in": "fade",
          "data-anim-trigger": "load",
        });
      }
    });

  /** Types a stagger interval into the row's box. */
  const setStagger = async (page: Page, value: string) => {
    const box = panel(page)
      .locator("div", { hasText: /^Stagger/ })
      .last()
      .getByLabel(/^Value,/);
    await box.click();
    await box.fill(value);
    await box.press("Enter");
  };

  /**
   * Each row's resolved entrance delay, in document order, in ms.
   *
   * ⚠️ Read from `--ain-dl` rather than from computed `animation-delay`. In the
   * canvas the computed value stays 0 because the base rule that consumes the
   * variable is gated on a `data-anim-state` the editor does not keep — the same
   * stripping that makes the state itself unassertable here. The custom property
   * is what the runtime writes and what the published page consumes, and
   * `animation.e2e.spec.ts` asserts the computed delay over there, where the
   * whole chain is live. Between them the claim is covered end to end.
   */
  const rowDelays = (page: Page) =>
    page.evaluate(() => {
      const frame = document.querySelector(
        "iframe.gjs-frame",
      ) as HTMLIFrameElement;
      const doc = frame.contentDocument!;
      return ["#e2e-heading", "#e2e-px"].map((sel) =>
        Math.round(
          parseFloat(
            (doc.querySelector(sel) as HTMLElement).style.getPropertyValue(
              "--ain-dl",
            ),
          ) || 0,
        ),
      );
    });

  const open = async (page: Page) => {
    await page.goto(`/templates/editor/${template.slug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    await seedTwoEntrances(page);
    // `#e2e-frame` is their parent — the container that would own the group.
    await canvas(page).locator("#e2e-frame").click();
    await panel(page).getByRole("button", { name: "Animation" }).click();
  };

  /**
   * ⚠️ The row appears because the container *owns two animated descendants* —
   * the runtime's own membership rule — not because of what type it is. Before
   * this, only a repeat was offered it.
   */
  test("offers a stagger on a plain container with animated children", async ({
    page,
  }) => {
    await open(page);
    await panel(page).getByRole("button", { name: "Add animation" }).click();

    await expect(
      panel(page).getByText("Stagger", { exact: true }),
    ).toBeVisible();
  });

  /**
   * ⚠️ **The offsets are the claim, not `data-anim-state`.**
   *
   * The obvious test — press play, watch each row flip to `entering` in turn —
   * cannot be written here, and not because of timing. A `MutationObserver` on
   * `data-anim-state` inside the canvas fires for the write and reports the
   * attribute already gone by the time the callback runs, and it does that for
   * the **existing** single-element play button exactly as much as for this one.
   * Whatever strips it is older than this feature and not what this feature is
   * about. Asserting it would be asserting the harness.
   *
   * What is observable, and is the whole point, is the geometry: after a press
   * the rows carry increasing delays, so they enter one after another. (The
   * debounced replay behind the slider can produce the same offsets — this
   * describes what a designer sees after pressing, which is the honest claim.)
   */
  test("offsets the rows so they enter one after another", async ({ page }) => {
    await open(page);
    await panel(page).getByRole("button", { name: "Add animation" }).click();
    await setStagger(page, "400");

    await panel(page).getByRole("button", { name: "Play the stagger" }).click();

    await expect.poll(() => rowDelays(page)).toEqual([0, 400]);
  });

  /**
   * ⚠️ Pressing twice must be identical to pressing once. `staggerContainer`
   * *adds* to whatever `--ain-dl` already holds, so a preview that did not
   * re-resolve every row from its attributes first would compound the offsets on
   * every press — 400ms, then 800, then 1200.
   */
  test("does not compound the offsets when replayed twice", async ({
    page,
  }) => {
    await open(page);
    await panel(page).getByRole("button", { name: "Add animation" }).click();
    await setStagger(page, "400");

    const play = panel(page).getByRole("button", { name: "Play the stagger" });
    await play.click();
    await expect.poll(() => rowDelays(page)).toEqual([0, 400]);

    await play.click();
    await play.click();
    // Still 400, not 1200.
    await expect.poll(() => rowDelays(page)).toEqual([0, 400]);
  });

  test("offers no preview until there is a stagger to preview", async ({
    page,
  }) => {
    await open(page);
    await panel(page).getByRole("button", { name: "Add animation" }).click();

    // The slider starts at its zero minimum, which is the absence of a stagger.
    await expect(
      panel(page).getByRole("button", { name: "Play the stagger" }),
    ).toBeDisabled();
  });
});
