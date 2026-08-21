import { expect, test, type Frame, type Page } from "@playwright/test";
import { DESIGNER_STATE, fixtures } from "./fixtures";

/**
 * Designer mode — the half no other suite can reach.
 *
 * `free-position.test.ts` runs headless, so it never constructs a view. But every
 * interesting thing this feature does needs one: the gate reads
 * `getComputedStyle`, the drag start point comes from used geometry, and the whole
 * mechanism is a mutation of options passed between two GrapesJS commands. None of
 * that is observable without a browser, and all of it depends on GrapesJS
 * internals that are not public API — which is exactly what an e2e spec is for.
 *
 * Two assertions here are regression tests for specific traps rather than for the
 * feature:
 *
 * - **The width must not change across a drag.** `CommandComponentDrag.onStart`
 *   freezes `width`/`height` into px whenever it finds a non-absolute element, and
 *   the project stylesheet is *unlayered* while Tailwind sits in
 *   `@layer utilities` — so one such write outranks every utility on the canvas
 *   *and* the published page, at every viewport, permanently. The plugin replaces
 *   `onStart` to stop it; this is what notices if that override is ever dropped.
 *
 * - **The element must land under the cursor.** The stock `getPosition` parses the
 *   `#id` rule at the current media and yields `(0, 0)` when there is none, which
 *   teleports the element to its containing block's origin on the first pixel of
 *   movement. The plugin measures instead.
 */
test.describe("Designer mode", () => {
  // The template and block editors are gated on `DESIGNER_ROLES`, and the
  // suite's default signed-in user is a customer. This is the only spec that
  // needs the designer.
  test.use({ storageState: DESIGNER_STATE });

  const template = fixtures().designerTemplate;

  const canvas = (page: Page) => page.frameLocator("iframe.gjs-frame");

  /** The canvas document itself, for reads Playwright locators cannot express. */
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
  };

  const designerToggle = (page: Page) =>
    page.getByRole("button", { name: "Designer mode" });

  /** Computed values, read from inside the frame where the layout actually is. */
  const boxOf = async (page: Page, selector: string) => {
    const frame = await canvasFrame(page);
    return frame.evaluate((sel) => {
      const el = document.querySelector(sel)!;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        position: cs.position,
        width: cs.width,
        height: cs.height,
        left: rect.left,
        top: rect.top,
        styleLeft: cs.left,
        styleTop: cs.top,
      };
    }, selector);
  };

  /**
   * Every `#id` declaration the CssComposer has for this element, as text.
   *
   * GrapesJS renders its rules into the canvas frame's own stylesheets, so this
   * reads what the editor would publish rather than what the browser resolved —
   * the only way to tell a `%` from the px it computes to.
   */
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
        const walk = (list: CSSRuleList) => {
          for (const rule of Array.from(list)) {
            if ((rule as CSSGroupingRule).cssRules) {
              walk((rule as CSSGroupingRule).cssRules);
            }
            if (rule.cssText.includes(needle)) out.push(rule.cssText);
          }
        };
        walk(rules);
      }
      return out.join("\n");
    }, `#${id}`);
  };

  /**
   * Free the heading, through the canvas indicator's overflow menu.
   *
   * Used to be a `[title="Free position"]` button on GrapesJS' floating toolbar;
   * that toolbar is gone (ADR 0028) and the action is now one of the shared
   * component actions, keyed `free-position`, offered by the indicator above the
   * frame and by the canvas right-click menu.
   */
  const freePosition = async (page: Page) => {
    await canvas(page).locator("#e2e-heading").click();
    await page
      .getByTestId("canvas-indicator")
      .getByTitle("Actions for this element")
      .click();
    await page.locator('[data-action="free-position"]').click();
  };

  test("the toggle is in the template editor", async ({ page }) => {
    await openTemplate(page);
    await expect(designerToggle(page)).toBeVisible();
  });

  /**
   * The gate that makes this a designer feature. `PluginFreePosition` is absent
   * from `UNDANGON_INVITATION_EDITOR_PLUGINS`, so the command is never registered
   * and `action-bar.tsx` renders no button — no role check anywhere in the UI.
   */
  test("the toggle is absent from the invitation editor", async ({ page }) => {
    // The *same designer's* own invitation, so this cannot pass merely because the
    // page failed to load: the gate is the plugin set, not the role.
    await page.goto(`/invitations/editor/${template.invitationSlug}`);
    // Wait for the project itself, not just the frame — a toggle is "absent" on a
    // page that never rendered, which would make this assertion worthless.
    await expect(canvas(page).locator("#e2e-heading")).toBeAttached({
      timeout: 60_000,
    });
    await expect(designerToggle(page)).toHaveCount(0);
  });

  /** With the mode off, nothing is offered — the feature is opt-in per session. */
  test("offers nothing until it is turned on", async ({ page }) => {
    await openTemplate(page);
    await canvas(page).locator("#e2e-heading").click();
    await expect(page.locator('[title="Free position"]')).toHaveCount(0);
  });

  test("frees an element in percentages, and leaves its height alone", async ({
    page,
  }) => {
    await openTemplate(page);
    const before = await boxOf(page, "#e2e-heading");
    expect(before.position).toBe("static");

    await designerToggle(page).click();
    await freePosition(page);

    const after = await boxOf(page, "#e2e-heading");
    expect(after.position).toBe("absolute");

    // Freeing must not move it. Anything else reads as destructive.
    expect(Math.abs(after.left - before.left)).toBeLessThan(2);
    expect(Math.abs(after.top - before.top)).toBeLessThan(2);

    const rules = await rulesFor(page, "e2e-heading");
    expect(rules).toMatch(/left:\s*[\d.]+%/);
    expect(rules).toMatch(/top:\s*[\d.]+%/);
    expect(rules).toMatch(/width:\s*[\d.]+%/);
    // Height stays content-driven, so a longer name is never clipped.
    expect(rules).not.toMatch(/[^-]height:/);
  });

  /**
   * The parent becomes a positioning frame in the same gesture, because an
   * absolute child with no positioned ancestor resolves against the page and flies
   * to its corner.
   */
  test("makes the parent a positioning frame", async ({ page }) => {
    await openTemplate(page);
    await designerToggle(page).click();
    await freePosition(page);

    const frame = await boxOf(page, "#e2e-frame");
    expect(frame.position).toBe("relative");

    // The heading was the box's only in-flow content, so the box would now measure
    // zero. `aspect-ratio` rather than a pixel height is what keeps it
    // proportional — and therefore what makes a percentage mean the same thing at
    // every width.
    expect(await rulesFor(page, "e2e-frame")).toMatch(/aspect-ratio/);
  });

  test("drags to where the cursor went, without resizing", async ({ page }) => {
    await openTemplate(page);
    await designerToggle(page).click();
    await freePosition(page);

    const before = await boxOf(page, "#e2e-heading");

    /**
     * **The element itself**, not a handle.
     *
     * There is no move handle any more — the floating toolbar went with ADR 0028
     * — and there does not need to be one: `ComponentView` binds `dragstart` on
     * every element it stamps `draggable="true"`, so a free element is dragged
     * directly. `free-position-canvas-css.ts` has said so all along by giving it
     * `cursor: move`.
     *
     * This is the proof that designer mode survived losing the toolbar. If it
     * ever fails, the toolbar removal is what to reconsider — not this
     * assertion.
     */
    const target = canvas(page).locator("#e2e-heading");
    const box = (await target.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 100, { steps: 12 });
    await page.mouse.up();

    const after = await boxOf(page, "#e2e-heading");

    // Moved, and in the direction the cursor went.
    expect(after.left).toBeGreaterThan(before.left);
    expect(after.top).toBeGreaterThan(before.top);

    // ⚠️ The width freeze. See the docblock at the top of this file.
    expect(after.width).toBe(before.width);
    expect(after.position).toBe("absolute");

    // Still relative to the frame, so it survives a viewport change.
    const rules = await rulesFor(page, "e2e-heading");
    expect(rules).toMatch(/left:\s*[\d.]+%/);
    expect(rules).toMatch(/top:\s*[\d.]+%/);
    expect(rules).not.toMatch(/width:\s*[\d.]+px/);
  });

  /**
   * ⚠️ The unit-respecting half ([ADR 0030]).
   *
   * The seeded default is still `%` — the test above pins that. What changes is
   * that an element the designer authored in **px** keeps px across a drag rather
   * than being converted to a percentage of its frame.
   *
   * `#e2e-px` arrives from the fixture already `position: absolute; left: 40px`,
   * so it needs no *Free position* first: it is already free, and the unit under
   * test is the one in its saved rule.
   *
   * Asserted through `rulesFor` — the canvas stylesheet — because computed style
   * resolves `%` and `px` to the same used pixels and cannot tell them apart.
   */
  test("keeps px across a drag when the designer authored px", async ({
    page,
  }) => {
    await openTemplate(page);
    await designerToggle(page).click();

    // Already free, so selecting it is the whole preparation.
    await canvas(page).locator("#e2e-px").click();

    const before = await boxOf(page, "#e2e-px");
    expect(before.position).toBe("absolute");
    expect(await rulesFor(page, "e2e-px")).toMatch(/left:\s*40px/);

    const box = (await canvas(page).locator("#e2e-px").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 50, from.y + 40, { steps: 10 });
    await page.mouse.up();

    const after = await boxOf(page, "#e2e-px");
    expect(after.left).toBeGreaterThan(before.left);

    const rules = await rulesFor(page, "e2e-px");
    expect(rules).toMatch(/left:\s*[\d.]+px/);
    expect(rules).not.toMatch(/left:\s*[\d.]+%/);
  });
});
