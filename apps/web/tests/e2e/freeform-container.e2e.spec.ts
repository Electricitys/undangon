import { expect, test, type Frame, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * The container decides the gesture ([ADR 0047]).
 *
 * `#e2e-flow` is a pure **layout** container — no `position` style, no
 * `data-srg-freeform` attribute — so a drag inside it goes through GrapesJS's
 * flow Sorter and *reorders*. `#e2e-frame` carries `position: relative` and an
 * absolute child, so it is freeform **by derivation**, and drags inside it move
 * freely — which is also the regression coverage for every document built before
 * the attribute existed.
 *
 * Helpers are copied from `free-position.e2e.spec.ts` rather than extracted:
 * they are four short functions, and the five locator traps documented in
 * `style-panel.ts` stay where they are.
 */
test.describe("Layout and freeform containers", () => {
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
    // Designer mode arms on `load`; settled geometry per the house discipline.
    await expect(canvas(page).locator("body[data-srg-freepos]")).toBeAttached();
    const frame = await canvasFrame(page);
    await expect
      .poll(() => frame.evaluate(() => document.documentElement.clientWidth))
      .toBe(390);
  };

  const boxOf = async (page: Page, selector: string) => {
    const frame = await canvasFrame(page);
    return frame.evaluate((sel) => {
      const el = document.querySelector(sel)!;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return { position: cs.position, left: rect.left, top: rect.top };
    }, selector);
  };

  const rulesFor = async (page: Page, id: string): Promise<string> => {
    const frame = await canvasFrame(page);
    return frame.evaluate((needle) => {
      const out: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(rules)) {
          if (rule.cssText.includes(needle)) out.push(rule.cssText);
        }
      }
      return out.join("\n");
    }, `#${id}`);
  };

  /**
   * ⚠️ The restored gesture — the one ADR 0045 removed globally. A drag on a
   * static child of a layout container re-orders through the flow Sorter: the
   * model order changes, nothing converts, no `left` is minted.
   */
  test("a drag inside a layout container reorders instead of converting", async ({
    page,
  }) => {
    await openTemplate(page);

    const order = async () => {
      const frame = await canvasFrame(page);
      return frame.evaluate(() =>
        [...document.querySelectorAll("#e2e-flow > *")].map((el) => el.id),
      );
    };
    expect(await order()).toEqual(["e2e-flow-a", "e2e-flow-b", "e2e-flow-c"]);

    await canvas(page).locator("#e2e-flow-a").click();
    const from = (await canvas(page).locator("#e2e-flow-a").boundingBox())!;
    const to = (await canvas(page).locator("#e2e-flow-c").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height - 2, {
      steps: 12,
    });
    await page.mouse.up();

    await expect.poll(order).toEqual(["e2e-flow-b", "e2e-flow-c", "e2e-flow-a"]);

    // Reordered, never converted: still static, and no offsets were minted.
    const after = await boxOf(page, "#e2e-flow-a");
    expect(after.position).toBe("static");
    expect(await rulesFor(page, "e2e-flow-a")).not.toMatch(/left:\s*[\d.]/);
  });

  /** The stamping is the routing made visible without a drag. */
  test("stamps flow in a layout container and auto in a freeform one", async ({
    page,
  }) => {
    await openTemplate(page);

    await expect(canvas(page).locator("#e2e-flow-a")).toHaveAttribute(
      "data-srg-drag",
      "flow",
    );
    // `#e2e-heading` sits in `#e2e-frame`, freeform by derivation (`#e2e-px`).
    await expect(canvas(page).locator("#e2e-heading")).toHaveAttribute(
      "data-srg-drag",
      "auto",
    );
  });

  /**
   * Derivation is the compatibility story ([ADR 0047]): `#e2e-frame` carries no
   * attribute, yet dragging its static heading still converts and moves — every
   * document built under ADR 0027/0045 keeps the gesture its designer learned.
   */
  test("a drag inside a derived-freeform container still converts and moves", async ({
    page,
  }) => {
    await openTemplate(page);
    const before = await boxOf(page, "#e2e-heading");
    expect(before.position).toBe("static");

    await canvas(page).locator("#e2e-heading").click();
    const box = (await canvas(page).locator("#e2e-heading").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 40, { steps: 10 });
    await page.mouse.up();

    const after = await boxOf(page, "#e2e-heading");
    expect(after.position).toBe("absolute");
    expect(after.left).toBeGreaterThan(before.left);
  });
});

/**
 * The Freeform toggle — a container's layout mode in the Auto layout group
 * ([ADR 0047]).
 *
 * The conversion-fidelity claims are asserted to the pixel, because "the size
 * was not retained" is the user report this whole feature answers. And every
 * undo claim rides GrapesJS's magic-fusion batching — tracked writes in one
 * synchronous callstack undo as one group — so the one-⌘Z tests are the
 * tripwire if a GrapesJS upgrade ever changes `undo(all = true)`.
 */
test.describe("The Freeform toggle", () => {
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

  const boxesOf = async (page: Page, selectors: string[]) => {
    const frame = await canvasFrame(page);
    return frame.evaluate(
      (sels) =>
        sels.map((sel) => {
          const el = document.querySelector(sel)!;
          const r = el.getBoundingClientRect();
          return {
            position: getComputedStyle(el).position,
            x: r.x,
            y: r.y,
            w: r.width,
            h: r.height,
          };
        }),
      selectors,
    );
  };

  const rulesFor = async (page: Page, id: string): Promise<string> => {
    const frame = await canvasFrame(page);
    return frame.evaluate((needle) => {
      const out: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(rules)) {
          if (rule.cssText.includes(needle)) out.push(rule.cssText);
        }
      }
      return out.join("\n");
    }, `#${id}`);
  };

  const CHILDREN = ["#e2e-flow-a", "#e2e-flow-b", "#e2e-flow-c"];

  const toggle = (page: Page) =>
    page.locator("[data-freeform-toggle]").getByRole("switch");

  const selectFlow = async (page: Page) => {
    await canvas(page).locator("#e2e-flow-a").click();
    await page.keyboard.press("Escape"); // select the parent container
    await expect(toggle(page)).toBeVisible();
  };

  test("converts every child without moving or resizing any of them", async ({
    page,
  }) => {
    await openTemplate(page);
    const before = await boxesOf(page, CHILDREN);

    await selectFlow(page);
    await toggle(page).click();

    const after = await boxesOf(page, CHILDREN);
    for (let i = 0; i < CHILDREN.length; i += 1) {
      expect(after[i]!.position, CHILDREN[i]).toBe("absolute");
      expect(Math.abs(after[i]!.x - before[i]!.x), CHILDREN[i]).toBeLessThan(2);
      expect(Math.abs(after[i]!.y - before[i]!.y), CHILDREN[i]).toBeLessThan(2);
      expect(Math.abs(after[i]!.w - before[i]!.w), CHILDREN[i]).toBeLessThan(2);
      expect(Math.abs(after[i]!.h - before[i]!.h), CHILDREN[i]).toBeLessThan(2);
    }

    // The frame pinned its proportions, and the mode is on the model.
    expect(await rulesFor(page, "e2e-flow")).toMatch(/aspect-ratio/);
    await expect(canvas(page).locator("#e2e-flow")).toHaveAttribute(
      "data-srg-freeform",
      "true",
    );
  });

  /**
   * ⚠️ The magic-fusion tripwire. Children, frame styles and the attribute all
   * land in one synchronous callstack, so one ⌘Z reverses the lot — INCLUDING
   * the frame's aspect-ratio, which the old `um.stop()` framing would have
   * silently left behind (a write inside that window is never recorded).
   */
  test("one undo reverses the whole conversion, frame styles included", async ({
    page,
  }) => {
    await openTemplate(page);
    await selectFlow(page);
    await toggle(page).click();
    await expect(canvas(page).locator("#e2e-flow")).toHaveAttribute(
      "data-srg-freeform",
      "true",
    );

    await page.keyboard.press("ControlOrMeta+z");

    const after = await boxesOf(page, CHILDREN);
    for (const box of after) expect(box.position).toBe("static");
    expect(await rulesFor(page, "e2e-flow")).not.toMatch(/aspect-ratio/);
    await expect(canvas(page).locator("#e2e-flow")).not.toHaveAttribute(
      "data-srg-freeform",
      "true",
    );
  });

  test("off returns every child to flow, and one undo restores freeform", async ({
    page,
  }) => {
    await openTemplate(page);
    await selectFlow(page);
    await toggle(page).click();
    await expect(toggle(page)).toBeChecked();

    await toggle(page).click();
    const off = await boxesOf(page, CHILDREN);
    for (const box of off) expect(box.position).toBe("static");
    // Explicit static, not a deletion — the same contract as the element switch.
    expect(await rulesFor(page, "e2e-flow-a")).toMatch(/position:\s*static/);

    await page.keyboard.press("ControlOrMeta+z");
    const restored = await boxesOf(page, CHILDREN);
    for (const box of restored) expect(box.position).toBe("absolute");
  });

  /**
   * The um.stop removal's other half ([ADR 0047]): undoing a single element's
   * conversion now un-frames the parent too. Before, the parent's
   * relative/aspect-ratio write happened inside a stopped tracker and silently
   * survived every undo.
   */
  test("undoing an element conversion un-frames the parent too", async ({
    page,
  }) => {
    await openTemplate(page);
    await canvas(page).locator("#e2e-flow-b").click();
    await page
      .locator("[data-free-position-toggle]")
      .getByRole("switch")
      .click();
    await expect
      .poll(async () => rulesFor(page, "e2e-flow"))
      .toMatch(/aspect-ratio/);

    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => rulesFor(page, "e2e-flow"))
      .not.toMatch(/aspect-ratio/);
  });

  test("never renders where the command is absent", async ({ page }) => {
    // The invitation editor: no FreePosition plugin, no command, no toggle.
    await page.goto(`/invitations/editor/${template.invitationSlug}`);
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    await canvas(page).locator("#e2e-heading").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-freeform-toggle]")).toHaveCount(0);
  });
});
