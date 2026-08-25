import { expect, test, type Frame, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * The flow-drag drop preview ([ADR 0048]): an insertion indicator drawn from
 * the sorter's own events, and a translucent ghost following the cursor —
 * replacing the stock `.gjs-placeholder`, which is rate-limited to ~10Hz and
 * suppressed here.
 *
 * Every claim is polled mid-drag with the mouse held down (the session law: a
 * single reading of something that varies proves nothing), and the Escape test
 * is the cleanup tripwire named in `RISKS.md {#drop-preview-cleanup}` — every
 * exit path funnels through `sorter:drag:end`, and this is what notices if a
 * GrapesJS upgrade changes that.
 *
 * Helpers copied from `freeform-container.e2e.spec.ts` per its own note.
 */
test.describe("The drop preview", () => {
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
    await expect(canvas(page).locator("#e2e-flow")).toBeAttached({
      timeout: 60_000,
    });
    await expect(canvas(page).locator("body[data-srg-freepos]")).toBeAttached();
    const frame = await canvasFrame(page);
    await expect
      .poll(() => frame.evaluate(() => document.documentElement.clientWidth))
      .toBe(390);
  };

  const order = async (page: Page) => {
    const frame = await canvasFrame(page);
    return frame.evaluate(() =>
      [...document.querySelectorAll("#e2e-flow > *")].map((el) => el.id),
    );
  };

  /** Starts a flow drag of `#e2e-flow-a` toward `#e2e-flow-c`, mouse held. */
  const startDrag = async (page: Page) => {
    await canvas(page).locator("#e2e-flow-a").click();
    const from = (await canvas(page).locator("#e2e-flow-a").boundingBox())!;
    const to = (await canvas(page).locator("#e2e-flow-c").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height - 2, {
      steps: 12,
    });
  };

  test("shows the indicator and the ghost mid-drag, and clears on drop", async ({
    page,
  }) => {
    await openTemplate(page);
    await startDrag(page);

    // The indicator promises a slot…
    const indicator = page.locator("[data-drop-indicator]");
    await expect.poll(() => indicator.count()).toBeGreaterThan(0);
    await expect(indicator).toHaveAttribute(
      "data-placement",
      /^(before|after)$/,
    );

    // …the ghost says what is being held…
    const ghost = page.locator("[data-drop-ghost]");
    await expect(ghost).toBeVisible();
    const ghostBox = (await ghost.boundingBox())!;
    expect(ghostBox.width).toBeLessThanOrEqual(245);
    expect(ghostBox.height).toBeLessThanOrEqual(165);

    // …the held element recedes…
    await expect(canvas(page).locator("#e2e-flow-a")).toHaveAttribute(
      "data-srg-lifted",
      "",
    );

    // …and the stock 10Hz caret stays retired.
    await expect(
      page.locator(".gjs-tools-gl > .gjs-placeholder"),
    ).toHaveCSS("display", "none");

    await page.mouse.up();

    await expect.poll(() => page.locator("[data-drop-indicator]").count()).toBe(0);
    await expect.poll(() => page.locator("[data-drop-ghost]").count()).toBe(0);
    await expect(canvas(page).locator("#e2e-flow-a")).not.toHaveAttribute(
      "data-srg-lifted",
      "",
    );
    await expect.poll(() => order(page)).toEqual([
      "e2e-flow-b",
      "e2e-flow-c",
      "e2e-flow-a",
    ]);
  });

  /**
   * ⚠️ The cleanup tripwire. Escape cancels through `Sorter.rollback`, which
   * still reaches `sorter:drag:end` — if a GrapesJS upgrade ever changes that,
   * this is what turns red instead of designers finding 40%-opacity elements.
   */
  test("escape cancels clean — no overlay, no lift, no reorder", async ({
    page,
  }) => {
    await openTemplate(page);
    const before = await order(page);
    await startDrag(page);
    await expect
      .poll(() => page.locator("[data-drop-ghost]").count())
      .toBeGreaterThan(0);

    await page.keyboard.press("Escape");

    await expect.poll(() => page.locator("[data-drop-indicator]").count()).toBe(0);
    await expect.poll(() => page.locator("[data-drop-ghost]").count()).toBe(0);
    await expect(canvas(page).locator("#e2e-flow-a")).not.toHaveAttribute(
      "data-srg-lifted",
      "",
    );
    expect(await order(page)).toEqual(before);
    await page.mouse.up();
  });

  /**
   * The block path, through the editor's own event bus.
   *
   * ⚠️ Honestly labeled: this is NOT a real panel drag. The Blocks panel uses
   * native HTML5 drag (`draggable` + `onDragStart`), which Playwright's mouse
   * events cannot arm across the iframe boundary — a simulated pointer never
   * produces `dragstart`. What this covers is the plugin's actual contract with
   * those events: `block:drag:start` opens the gate for an indicator and no
   * ghost, a `sorter:drag` frame renders, and `sorter:drag:end` clears — the
   * same events the real panel fires, minus the browser's dnd machinery.
   */
  test("a block drag shows the indicator and no ghost", async ({ page }) => {
    await openTemplate(page);

    const emit = (script: string) =>
      page.evaluate((body) => {
        const frame = document.querySelector(
          "iframe.gjs-frame",
        ) as HTMLIFrameElement;
        const el = [...frame.contentDocument!.body.querySelectorAll("*")].find(
          (node) => (node as never as { __gjsv?: unknown }).__gjsv,
        ) as never as { __gjsv: { model: Record<string, never> } };
        const cmp = el.__gjsv.model as never as Record<string, never>;
        const em = ((cmp as never as { em?: unknown }).em ??
          (cmp as never as { opt?: { em?: unknown } }).opt
            ?.em) as never as { Editor?: unknown; getEditor?: () => unknown };
        const editor = (em.Editor ?? em.getEditor?.()) as never as {
          trigger: (event: string, payload?: unknown) => void;
        };
        // eslint-disable-next-line no-new-func
        new Function("editor", body)(editor);
      }, script);

    await emit(`editor.trigger("block:drag:start");`);
    await emit(`editor.trigger("sorter:drag", {
      target: document.querySelector("iframe.gjs-frame"),
      dims: [{ top: 10, left: 10, width: 200, height: 40, dir: true }],
      pos: { index: 0, placement: "before" },
      x: 50, y: 50,
    });`);

    await expect
      .poll(() => page.locator("[data-drop-indicator]").count())
      .toBeGreaterThan(0);
    await expect(page.locator("[data-drop-ghost]")).toHaveCount(0);

    await emit(`editor.trigger("sorter:drag:end");`);
    await expect.poll(() => page.locator("[data-drop-indicator]").count()).toBe(0);
  });
});
