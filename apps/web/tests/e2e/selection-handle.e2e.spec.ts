import { expect, test, type Frame, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * The handle on the selection, the drag gate, and ⌘D.
 *
 * All three are gestures, so none of them is observable in a headless editor —
 * `general.test.ts` pins the rules and `rotation.test.ts` the maths, and what is
 * left over is exactly what needs a browser:
 *
 * - the bubble is **passive in flow mode and live in Designer mode**, which is the
 *   compromise [ADR 0029] makes because a drag started outside the iframe reaches
 *   the sorter, and the sorter takes no start point;
 * - **select-first** actually stops a drag, which depends on selection happening
 *   on `click` — i.e. *after* `dragstart` — and no unit test can see that ordering;
 * - a rotation writes `rotate` and leaves the position alone.
 */
test.describe("The selection handle", () => {
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");

  const canvasFrame = async (page: Page): Promise<Frame> => {
    const handle = await page.locator("iframe.gjs-frame").elementHandle();
    const frame = await handle!.contentFrame();
    if (!frame) throw new Error("No canvas frame");
    return frame;
  };

  const openTemplate = async (page: Page) => {
    await page.goto(`/templates/editor/${template.slug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    // Designer mode is the default ([ADR 0045]); waiting for its attribute is what
    // keeps the flow-mode test's OFF click from racing the load runner.
    await expect(canvas(page).locator("body[data-srg-freepos]")).toBeAttached();
    // And settled geometry — see `openTemplate` in `free-position.e2e.spec.ts`.
    const frame = await canvasFrame(page);
    await expect
      .poll(() => frame.evaluate(() => document.documentElement.clientWidth))
      .toBe(390);
  };

  const designerToggle = (page: Page) =>
    page.getByRole("button", { name: "Designer mode" });

  /** The bubble is portalled into GrapesJS' tools element, in the top document. */
  const moveGrip = (page: Page) => page.locator('[data-action="move"]');
  const rotateGrip = (page: Page) => page.locator('[data-action="rotate"]');

  const styleOf = async (page: Page, selector: string) => {
    const frame = await canvasFrame(page);
    return frame.evaluate((sel) => {
      const el = document.querySelector(sel)!;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        position: cs.position,
        rotate: cs.rotate,
        transform: cs.transform,
        left: rect.left,
        top: rect.top,
        width: cs.width,
      };
    }, selector);
  };

  /**
   * The *Free position* action lives in the indicator's `⋯` menu (ADR 0028), so it
   * has to be opened first — same helper as `free-position.e2e.spec.ts`.
   */
  const freePosition = async (page: Page) => {
    await canvas(page).locator("#e2e-heading").click();
    await page
      .getByTestId("canvas-indicator")
      .getByTitle("Actions for this element")
      .click();
    await page.locator('[data-action="free-position"]').click();
  };

  /** A drag on the element itself, which is how a free element is moved. */
  const dragBy = async (page: Page, dx: number, dy: number) => {
    const box = (await canvas(page).locator("#e2e-heading").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
    await page.mouse.up();
  };

  test("shows a passive badge in flow mode", async ({ page }) => {
    await openTemplate(page);
    // Flow mode is the escape hatch now, not the default — construct it.
    await designerToggle(page).click();
    await expect(canvas(page).locator("body[data-srg-freepos]")).toHaveCount(0);
    await canvas(page).locator("#e2e-heading").click();

    // Present — with the toolbar gone there was previously nothing at all saying
    // an element could be dragged.
    await expect(moveGrip(page)).toBeVisible();
    // But not grabbable: a drag from here would arm the sorter, which is
    // click-to-pick-up rather than a drag. See the file docblock.
    await expect(moveGrip(page)).toHaveAttribute("data-live", "false");
    await expect(rotateGrip(page)).toHaveCount(0);
  });

  test("becomes live, and grows a rotate grip, in Designer mode", async ({
    page,
  }) => {
    await openTemplate(page);
    await freePosition(page);

    await expect(moveGrip(page)).toHaveAttribute("data-live", "true");
    await expect(rotateGrip(page)).toBeVisible();
  });

  /**
   * ⚠️ Live **without** freeing first — but only inside a freeform container
   * ([ADR 0047] narrowing [ADR 0045]): the drag converts a static element itself
   * when its container is freeform. `#e2e-frame` is freeform *by derivation*
   * (it holds the absolute `#e2e-px`), so this doubles as the compatibility
   * regression for pre-attribute documents.
   */
  test("the move grip is live on a static element in a freeform container", async ({
    page,
  }) => {
    await openTemplate(page);
    await canvas(page).locator("#e2e-heading").click();

    await expect(moveGrip(page)).toHaveAttribute("data-live", "true");
  });

  /**
   * And dead in a **layout** container: the drag there is a flow reorder through
   * the Sorter, which is not driven from the grip — the same reason it is a
   * passive badge with the mode off.
   */
  test("the move grip stays a badge on a static element in a layout container", async ({
    page,
  }) => {
    await openTemplate(page);
    await canvas(page).locator("#e2e-flow-a").click();

    await expect(moveGrip(page)).toHaveAttribute("data-live", "false");
  });

  /**
   * The accidental-drag fix, end to end. This is the assertion no unit test can
   * make: it depends on GrapesJS selecting on `click`, which fires *after* the
   * `dragstart` the gate aborts.
   */
  test("a drag on an unselected element moves nothing", async ({
    page,
  }) => {
    await openTemplate(page);
    await freePosition(page);

    /**
     * Escape selects the parent, which deselects the heading — and it is one of the
     * two keymaps this change added, so this exercises it too.
     *
     * Two things about this that are not obvious. Clicking `#e2e-frame` instead was
     * the first attempt and does not work: the heading sits at the box's centre,
     * which is where Playwright clicks, so the "deselect" re-selected the very
     * element under test. And the click on the canvas below is not redundant —
     * *Free position* was reached through a Radix menu, so focus is on the menu's
     * trigger in the top document, and Escape there is swallowed before keymaster
     * sees it. Clicking the canvas puts focus back where a designer's would be.
     */
    await canvas(page).locator("#e2e-heading").click();
    await page.keyboard.press("Escape");
    /*
     * ⚠️ This assertion has now flipped twice, and each flip was the model
     * changing under it. Originally `"false"` (a static element's grip was dead).
     * [ADR 0045] made it `"true"` (any drag converts). [ADR 0047] makes it
     * `"false"` again — the selected element after Escape is `#e2e-frame`, whose
     * *parent* is the wrapper, a **layout** container, so the frame's own drag is
     * a flow reorder and its grip is a badge. The claim under test never changed:
     * dragging the unselected *heading* moves nothing.
     */
    await expect(moveGrip(page)).toHaveAttribute("data-live", "false");
    const before = await styleOf(page, "#e2e-heading");

    await dragBy(page, 60, 80);
    const afterFirst = await styleOf(page, "#e2e-heading");

    // The whole guarantee: an unmeant drag moves nothing.
    expect(Math.abs(afterFirst.left - before.left)).toBeLessThan(2);
    expect(Math.abs(afterFirst.top - before.top)).toBeLessThan(2);

    /**
     * Selecting it deliberately, then dragging, does move it.
     *
     * The click is not ceremony. An earlier version had the gate select the target
     * on abort so this step would be unnecessary — and it does not survive: a drag
     * ends with a `click` whose target is the common ancestor of the mousedown and
     * the mouseup, so the browser re-selects an ancestor a moment later. Measured
     * in this very spec, the wrapper ended up selected. The gate promises that
     * nothing moves, not that something gets selected.
     */
    await canvas(page).locator("#e2e-heading").click();
    await expect(moveGrip(page)).toHaveAttribute("data-live", "true");

    await dragBy(page, 60, 80);
    const afterSecond = await styleOf(page, "#e2e-heading");
    expect(afterSecond.left).toBeGreaterThan(before.left + 20);
    expect(afterSecond.top).toBeGreaterThan(before.top + 20);
  });

  /**
   * ⚠️ The reason rotation is stored in `rotate` and not `transform`.
   *
   * Every animation preset's keyframes end at `transform: none` with
   * `animation-fill-mode: both`, so a rotation written into `transform` would be
   * erased forever by any entrance. This asserts the property that was actually
   * written, not merely that the element looks turned.
   */
  test("rotating writes the independent rotate property", async ({ page }) => {
    await openTemplate(page);
    await freePosition(page);

    const before = await styleOf(page, "#e2e-heading");

    const grip = (await rotateGrip(page).boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    // Sideways from a grip that sits below the element turns it.
    await page.mouse.move(grip.x + 120, grip.y + 40, { steps: 12 });
    await page.mouse.up();

    /**
     * Polled, not read once.
     *
     * The gesture ends in this feature's own `pointerup` handler, which writes the
     * stored value after the drag stream — so a single read straight after
     * `mouse.up()` races it. It passed in isolation and failed inside the full
     * suite, which is exactly the shape of that race.
     */
    const rulesFor = async () => {
      const frame = await canvasFrame(page);
      return frame.evaluate(() =>
        Array.from(document.styleSheets)
          .flatMap((sheet) => {
            try {
              return Array.from(sheet.cssRules);
            } catch {
              return [];
            }
          })
          .map((rule) => rule.cssText)
          .filter((text) => text.includes("#e2e-heading"))
          .join("\n"),
      );
    };

    // ⚠️ Written as `rotate`, and never as a `transform`.
    await expect.poll(rulesFor).toMatch(/rotate:/);
    expect(await rulesFor()).not.toMatch(/transform:/);

    const after = await styleOf(page, "#e2e-heading");
    expect(after.rotate).not.toBe("none");
    expect(after.rotate).toMatch(/deg/);

    // And it is a rotation, not a move.
    expect(after.position).toBe("absolute");
    expect(after.width).toBe(before.width);
  });

  test("⌘D duplicates the selection", async ({ page }) => {
    await openTemplate(page);
    const frame = await canvasFrame(page);
    const count = () =>
      frame.evaluate(() => document.querySelectorAll("h1").length);

    await canvas(page).locator("#e2e-heading").click();
    expect(await count()).toBe(1);

    await page.keyboard.press("ControlOrMeta+d");
    await expect.poll(count).toBe(2);
  });

  /**
   * Coverage for the state the test above cannot reach, and an honest note about
   * what it does *not* prove.
   *
   * The assertion above clicks the canvas immediately before pressing, leaving
   * `document.activeElement` as the `<iframe>`. A designer is far more often on a
   * panel control. Both states are now covered — and both **passed before any of
   * this change**, which is exactly why they are framed as coverage rather than as
   * a regression test: `Canvas.isInputFocused()` was measured returning `false` in
   * each, so the keymap gate was never what broke Ctrl+D.
   *
   * ⚠️ What no Playwright spec can assert: that the *browser* did not also act.
   * `keyboard.press` goes through CDP and never fires Chrome's own bookmark
   * accelerator, so "Ctrl+D does not bookmark" is unobservable here. The
   * capture-phase claim in `plugins/General` is defended by reasoning and by
   * `hotkeys.test.ts`, not by this file.
   */
  test("⌘D works from a panel-focused state too", async ({ page }) => {
    await openTemplate(page);
    const frame = await canvasFrame(page);
    const count = () =>
      frame.evaluate(() => document.querySelectorAll("h1").length);

    await canvas(page).locator("#e2e-heading").click();
    expect(await count()).toBe(1);

    await designerToggle(page).click();
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName ?? ""))
      .toBe("BUTTON");

    await page.keyboard.press("ControlOrMeta+d");
    await expect.poll(count).toBe(2);
  });

  test("undo works from a panel-focused state too", async ({ page }) => {
    await openTemplate(page);
    const frame = await canvasFrame(page);
    const count = () =>
      frame.evaluate(() => document.querySelectorAll("h1").length);

    await canvas(page).locator("#e2e-heading").click();
    await page.keyboard.press("ControlOrMeta+d");
    await expect.poll(count).toBe(2);

    await designerToggle(page).click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(count).toBe(1);
  });

  /**
   * ⚠️ **This one is a real regression test** — it fails without the removal.
   *
   * GrapesJS binds `a`/`s`/`d`/`w` to select parent / next / previous / first
   * child, with no modifier. They are not harmlessly dead: `isInputFocused()` was
   * measured returning `false` after both a canvas click and a panel click, so a
   * stray keystroke moved the selection with nothing on screen explaining it.
   *
   * Asserted on the **canvas' own** `gjs-selected` marker rather than on any panel
   * chrome, so the assertion cannot pass by matching nothing.
   */
  test("the bare letters no longer move the selection", async ({ page }) => {
    await openTemplate(page);
    const frame = await canvasFrame(page);

    const selectedId = () =>
      frame.evaluate(
        () => document.querySelector(".gjs-selected")?.getAttribute("id") ?? "none",
      );

    await canvas(page).locator("#e2e-heading").click();
    await expect.poll(selectedId).toBe("e2e-heading");

    for (const key of ["a", "d", "w", "s"]) {
      await page.keyboard.press(key);
    }

    // Still the heading: `d` would have stepped into a child, `a` to the parent.
    expect(await selectedId()).toBe("e2e-heading");
  });
});
