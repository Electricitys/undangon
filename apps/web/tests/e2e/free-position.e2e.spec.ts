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
    /*
     * Designer mode is the default ([ADR 0045]), armed on the editor's `load` —
     * which can land after the heading is attached. Waiting for the canvas-body
     * attribute is what makes "toggle it off" tests deterministic: a click that
     * raced the load runner would turn the mode ON instead.
     */
    await expect(canvas(page).locator("body[data-srg-freepos]")).toBeAttached();
    /*
     * ⚠️ And wait for the frame to reach its device width. The toggle click every
     * test used to make added round-trips that let layout settle by accident;
     * without it, a right-anchored element read "before" measurements while the
     * frame was still resizing toward 390px — `right: 40px` computes a different
     * `left` at every intermediate width, which is exactly the settled-geometry
     * discipline `layers-panel.e2e.spec.ts` exists to teach.
     */
    const frame = await canvasFrame(page);
    await expect
      .poll(() => frame.evaluate(() => document.documentElement.clientWidth))
      .toBe(390);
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

  /** The mode is the default now ([ADR 0045]); off is the per-session escape. */
  test("is on at load, and toggling it off disables free drag", async ({
    page,
  }) => {
    await openTemplate(page);
    // openTemplate already proved the attribute; the button agrees.
    const before = await boxOf(page, "#e2e-px");

    await designerToggle(page).click();
    await expect(
      canvas(page).locator("body[data-srg-freepos]"),
    ).toHaveCount(0);

    // With the mode off, a drag on a free element moves nothing.
    await canvas(page).locator("#e2e-px").click();
    const box = (await canvas(page).locator("#e2e-px").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 50, from.y + 40, { steps: 10 });
    await page.mouse.up();

    const after = await boxOf(page, "#e2e-px");
    expect(Math.abs(after.left - before.left)).toBeLessThan(2);
    expect(Math.abs(after.top - before.top)).toBeLessThan(2);
  });

  test("frees an element in percentages, and leaves its height alone", async ({
    page,
  }) => {
    await openTemplate(page);
    const before = await boxOf(page, "#e2e-heading");
    expect(before.position).toBe("static");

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
    await freePosition(page);

    const frame = await boxOf(page, "#e2e-frame");
    expect(frame.position).toBe("relative");

    // The heading was the box's only in-flow content, so the box would now measure
    // zero. `aspect-ratio` rather than a pixel height is what keeps it
    // proportional — and therefore what makes a percentage mean the same thing at
    // every width.
    expect(await rulesFor(page, "e2e-frame")).toMatch(/aspect-ratio/);
  });

  /**
   * The *Free position* switch — the `position` radio's replacement in the Design
   * arrangement ([ADR 0045]). ON runs the same measured conversion as the drag and
   * the menu action; OFF writes an explicit `position: static`, which is the part
   * that must hold even when the position came from a class.
   */
  test.describe("the Free position switch", () => {
    const toggle = (page: Page) =>
      page.locator("[data-free-position-toggle]").getByRole("switch");

    test("replaces the position radio in the Design panel", async ({ page }) => {
      await openTemplate(page);
      await canvas(page).locator("#e2e-heading").click();

      await expect(toggle(page)).toBeVisible();
      // The four-value radio is gone from Design mode…
      const panel = page.locator(".gjs-custom-style-manager");
      await expect(panel.getByRole("tab", { name: "static" })).toHaveCount(0);
      // …and the property survives in the CSS tab for whoever thinks in keywords.
      await panel.getByRole("tab", { name: "CSS" }).click();
      await panel
        .locator('[data-slot="accordion-trigger"]')
        .filter({ hasText: "General" })
        .click();
      await expect(panel.getByRole("tab", { name: "static" })).toBeVisible();
    });

    test("frees in place when switched on, and one undo restores", async ({
      page,
    }) => {
      await openTemplate(page);
      const before = await boxOf(page, "#e2e-heading");
      expect(before.position).toBe("static");

      await canvas(page).locator("#e2e-heading").click();
      await toggle(page).click();

      const after = await boxOf(page, "#e2e-heading");
      expect(after.position).toBe("absolute");
      // Freeing must not move it — the same claim the menu action pins.
      expect(Math.abs(after.left - before.left)).toBeLessThan(2);
      expect(Math.abs(after.top - before.top)).toBeLessThan(2);
      await expect(toggle(page)).toBeChecked();

      await page.keyboard.press("ControlOrMeta+z");
      await expect
        .poll(async () => (await boxOf(page, "#e2e-heading")).position)
        .toBe("static");
    });

    /**
     * ⚠️ The conversion-fidelity claim ([ADR 0047]): freeing an element must not
     * move it or resize it — position AND size, margins included. `#e2e-flow-b`
     * carries `mt-8` precisely because CSS `left`/`top` offset the *margin* edge:
     * before the fix, converting it dropped the box 32px on the spot. And it is a
     * plain div, so the height snapshot is exercised too — a text element would
     * skip it by design.
     */
    test("frees a margined element without moving or resizing it", async ({
      page,
    }) => {
      await openTemplate(page);
      const before = await boxOf(page, "#e2e-flow-b");
      expect(before.position).toBe("static");

      await canvas(page).locator("#e2e-flow-b").click();
      await toggle(page).click();

      const after = await boxOf(page, "#e2e-flow-b");
      expect(after.position).toBe("absolute");
      expect(Math.abs(after.left - before.left)).toBeLessThan(2);
      expect(Math.abs(after.top - before.top)).toBeLessThan(2);
      expect(Math.abs(parseFloat(after.width) - parseFloat(before.width))).toBeLessThan(2);
      expect(Math.abs(parseFloat(after.height) - parseFloat(before.height))).toBeLessThan(2);

      const rules = await rulesFor(page, "e2e-flow-b");
      // A non-text element snapshots its height; margins are explicit zeros.
      expect(rules).toMatch(/height:\s*[\d.]+%/);
      expect(rules).toMatch(/margin-block:\s*0/);
    });

    /**
     * ⚠️ The OFF write is an explicit `static`, not a deletion — asserted through
     * `rulesFor` because a deletion and an override *compute* the same here, and
     * only the authored rule can tell them apart.
     */
    test("returns to flow when switched off, by explicit static", async ({
      page,
    }) => {
      await openTemplate(page);
      await canvas(page).locator("#e2e-px").click();
      // `#e2e-px` arrives absolute from the fixture, so the switch starts ON.
      await expect(toggle(page)).toBeChecked();

      await toggle(page).click();

      await expect
        .poll(async () => (await boxOf(page, "#e2e-px")).position)
        .toBe("static");
      const rules = await rulesFor(page, "e2e-px");
      expect(rules).toMatch(/position:\s*static/);
      expect(rules).not.toMatch(/left:\s*\d/);
    });
  });

  /**
   * Arrow-key nudging — a 1px drag from the keyboard ([ADR 0045]), written through
   * the same constraint-preserving path as the pointer ([ADR 0042]). What only a
   * browser can prove: the keymap gate routes arrows to the canvas when a canvas
   * element has focus, and to a Style panel field when the field does.
   */
  test.describe("arrow-key nudge", () => {
    test("moves a free element 1px, and 10px with shift", async ({ page }) => {
      await openTemplate(page);
      await canvas(page).locator("#e2e-px").click();

      // Authored `left: 40px` by the fixture — the deltas are exact in px.
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(async () => rulesFor(page, "e2e-px"))
        .toMatch(/left:\s*41px/);

      await page.keyboard.press("Shift+ArrowRight");
      await expect
        .poll(async () => rulesFor(page, "e2e-px"))
        .toMatch(/left:\s*51px/);

      await page.keyboard.press("ArrowDown");
      await expect
        .poll(async () => rulesFor(page, "e2e-px"))
        .toMatch(/top:\s*41px/);
    });

    /** The dock survives: the nudge moves `right`, and `left` never appears. */
    test("a right-docked element keeps its dock across a nudge", async ({
      page,
    }) => {
      await openTemplate(page);
      await canvas(page).locator("#e2e-docked").click();

      await page.keyboard.press("ArrowRight");

      await expect
        .poll(async () => rulesFor(page, "e2e-docked"))
        .toMatch(/right:\s*39px/);
      expect(await rulesFor(page, "e2e-docked")).not.toMatch(/left:\s*\d/);
    });

    /**
     * ⚠️ The keymap gate's half of the contract ([ADR 0035]): focus in a text
     * entry silences every canvas keymap, so arrows step the field's own value
     * and the element does not move.
     */
    test("arrows inside a style field never nudge the canvas", async ({
      page,
    }) => {
      await openTemplate(page);
      await canvas(page).locator("#e2e-px").click();

      const field = page
        .locator(".gjs-custom-style-manager")
        .getByLabel("Left", { exact: true });
      await field.click();
      await page.keyboard.press("ArrowUp");

      // The field stepped…
      await expect(field).toHaveValue("41px");
      // …and the element's own `top` was never written.
      expect(await rulesFor(page, "e2e-px")).not.toMatch(/top:\s*41px/);
    });

    test("a static element does not move from the keyboard", async ({
      page,
    }) => {
      await openTemplate(page);
      const before = await boxOf(page, "#e2e-heading");
      await canvas(page).locator("#e2e-heading").click();

      await page.keyboard.press("ArrowRight");
      // Deliberate: no auto-free on a keypress — that is the drag's gesture.
      const after = await boxOf(page, "#e2e-heading");
      expect(after.left).toBe(before.left);
      expect(after.position).toBe("static");
    });
  });

  /**
   * ⚠️ The Figma entry ([ADR 0045]): no *Free position* action, no panel edit —
   * select and drag. Hook A converts the one `not-positioned` refusal on the way
   * (the same measured conversion the menu action runs) and the drag proceeds.
   *
   * The click first is load-bearing, not setup: the accidental-drag gate aborts a
   * drag on an unselected element, so "select, then drag" is the real gesture.
   */
  test("auto-frees a static element on the first drag", async ({ page }) => {
    await openTemplate(page);

    const before = await boxOf(page, "#e2e-heading");
    expect(before.position).toBe("static");

    await canvas(page).locator("#e2e-heading").click();

    const box = (await canvas(page).locator("#e2e-heading").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 80, { steps: 12 });
    await page.mouse.up();

    const after = await boxOf(page, "#e2e-heading");
    expect(after.position).toBe("absolute");
    expect(after.left).toBeGreaterThan(before.left);
    expect(after.top).toBeGreaterThan(before.top);
    // The conversion seeds width as a % equal to the measured px, so nothing
    // visibly resizes — the same width freeze every drag test guards.
    expect(after.width).toBe(before.width);

    const rules = await rulesFor(page, "e2e-heading");
    expect(rules).toMatch(/left:\s*[\d.]+%/);
    expect(rules).toMatch(/position:\s*absolute/);
  });

  /**
   * Two entries, deliberately ([ADR 0045]): coalescing would hold the undo tracker
   * open across a cancellable gesture. First ⌘Z returns the element to where the
   * drag picked it up — still free — and the second restores flow.
   */
  test("undo twice returns an auto-freed element to flow", async ({ page }) => {
    await openTemplate(page);

    const before = await boxOf(page, "#e2e-heading");
    await canvas(page).locator("#e2e-heading").click();

    const box = (await canvas(page).locator("#e2e-heading").boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 80, { steps: 12 });
    await page.mouse.up();

    await page.keyboard.press("ControlOrMeta+z");
    // Back at the pick-up point, still free.
    await expect
      .poll(async () => (await boxOf(page, "#e2e-heading")).position)
      .toBe("absolute");
    await expect
      .poll(async () => Math.abs((await boxOf(page, "#e2e-heading")).left - before.left))
      .toBeLessThan(2);

    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => (await boxOf(page, "#e2e-heading")).position)
      .toBe("static");
  });

  test("drags to where the cursor went, without resizing", async ({ page }) => {
    await openTemplate(page);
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

  /**
   * ⚠️ A drag moves a constraint's numbers and never its mode ([ADR 0042]).
   *
   * Before this, the pad and the canvas disagreed about the same document: the pad
   * wrote a right-docked element correctly and the first drag flattened it to a
   * `left` pin. Everything below is unreachable from `constraints.test.ts`, which
   * cannot construct a view — most of all the load-bearing browser assumption that
   * `getComputedStyle(el).right` reports a *used* px value on an `auto`-right box,
   * which is what the whole far-edge derivation rests on.
   *
   * Each fixture arrives already positioned, so selecting it is the whole
   * preparation — and the mode under test is the one in its saved rule, recovered
   * by `readConstraint` rather than set up here.
   */
  test.describe("a drag preserves the constraint", () => {
    /** Drag an already-free element by a delta, and settle. */
    const dragBy = async (page: Page, id: string, dx: number, dy: number) => {
      await canvas(page).locator(`#${id}`).click();
      const box = (await canvas(page).locator(`#${id}`).boundingBox())!;
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + dx, from.y + dy, { steps: 10 });
      await page.mouse.up();
    };

    test("a right-docked element stays right-docked, and its far edge moves", async ({
      page,
    }) => {
      await openTemplate(page);

      const before = await boxOf(page, "#e2e-docked");
      const rightBefore = parseFloat(
        (await rulesFor(page, "e2e-docked")).match(/right:\s*([\d.]+)px/)![1]!,
      );

      await dragBy(page, "e2e-docked", -60, 0);

      const rules = await rulesFor(page, "e2e-docked");
      const rightAfter = parseFloat(rules.match(/right:\s*([\d.]+)px/)![1]!);

      // Still docked: the far edge is the declaration, and no near edge appeared.
      expect(rules).toMatch(/right:\s*[\d.]+px/);
      expect(rules).not.toMatch(/left:\s*[\d.]+px/);
      expect(rules).not.toMatch(/left:\s*[\d.]+%/);

      const after = await boxOf(page, "#e2e-docked");

      /**
       * ⚠️ **The load-bearing assertion**, and the reason it is written against the
       * box rather than against the mouse delta: the pointer moves in *screen* px
       * while `right` is an unzoomed frame value, and the canvas is zoomed to fit,
       * so "dragged 60, expect 60" is only true at 100%. What is true at every zoom
       * is the derivation itself — the gap to the far edge grows by exactly the
       * distance the box travelled.
       *
       * Nothing in the unit layer can check this. It is the whole reason the origin
       * is read from computed style: that `getComputedStyle(el).right` reports a
       * real *used* px value on an `auto`-right box, not the string `"auto"`.
       */
      expect(after.left).toBeLessThan(before.left);
      expect(rightAfter - rightBefore).toBeCloseTo(before.left - after.left, 0);

      // And the same width freeze the whole feature guards against.
      expect(after.width).toBe(before.width);
    });

    /**
     * The mid-drag over-constraint, which is why mid-drag and final writes emit the
     * *same* declarations rather than the cheaper "move `left` per frame, fix it up
     * on release".
     *
     * ⚠️ Asserted on `#e2e-scaled` specifically, and the choice is load-bearing:
     * that element has `width: auto` with both edges pinned, so writing one edge
     * without the other genuinely leaves it over-constrained and the browser
     * stretches it. `#e2e-docked` cannot show this — it carries an explicit
     * `width: 120px`, so there is nothing to stretch and the assertion would pass
     * against the *unfixed* plugin. Confirmed by reverting: on `#e2e-docked` this
     * passed either way, which is a test that proves nothing.
     *
     * Read with the mouse still down; it is gone by mouseup.
     */
    test("does not resize while it is being dragged", async ({ page }) => {
      await openTemplate(page);

      const before = await boxOf(page, "#e2e-scaled");

      await canvas(page).locator("#e2e-scaled").click();
      const box = (await canvas(page).locator("#e2e-scaled").boundingBox())!;
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 40, from.y, { steps: 8 });

      /**
       * Within a pixel, not bit-identical: both edges are written as percentages
       * rounded to two decimals, so the derived width drifts by ~0.02px per drag.
       * That is the rounding, and it is bounded. The failure this guards against is
       * two orders of magnitude larger — the box visibly growing by the whole drag
       * distance because only one of its two edges moved.
       */
      const during = await boxOf(page, "#e2e-scaled");
      expect(parseFloat(during.width)).toBeCloseTo(parseFloat(before.width), 1);

      await page.mouse.up();
    });

    /**
     * ⚠️ The stretch/scale collision, in a real cascade. The units *are* what
     * separates the two modes, so a scale that came back in px would read as a
     * stretch — a different constraint, not a rounding.
     */
    test("a scaled element keeps both edges in percent", async ({ page }) => {
      await openTemplate(page);

      await dragBy(page, "e2e-scaled", 40, 0);

      const rules = await rulesFor(page, "e2e-scaled");
      expect(rules).toMatch(/left:\s*[\d.]+%/);
      expect(rules).toMatch(/right:\s*[\d.]+%/);
      expect(rules).not.toMatch(/left:\s*[\d.]+px/);
      expect(rules).not.toMatch(/right:\s*[\d.]+px/);
    });

    /**
     * ⚠️ A centred axis is immovable, and that is the decision rather than a bug —
     * `margin-inline: auto` carries no offset a drag could move
     * (`RISKS.md {#centred-axis-immovable}`). What must never happen is the old
     * behaviour: silently converting the centring to a `left` pin.
     */
    test("a centred element does not lose its centring to a drag", async ({
      page,
    }) => {
      await openTemplate(page);

      const before = await boxOf(page, "#e2e-centred");

      await dragBy(page, "e2e-centred", 70, 40);

      const rules = await rulesFor(page, "e2e-centred");
      expect(rules).toMatch(/margin-inline:\s*auto/);
      expect(rules).toMatch(/left:\s*0/);
      expect(rules).toMatch(/right:\s*0/);

      const after = await boxOf(page, "#e2e-centred");
      // Locked horizontally, free vertically — the axes are independent.
      expect(after.left).toBe(before.left);
      expect(after.top).toBeGreaterThan(before.top);
    });

    /**
     * The designer-visible proof, and the one assertion that spans both writers:
     * the pad reads the document back after the canvas has written to it. If the
     * drag ever flattens a mode again, this is what says so in the designer's own
     * terms.
     */
    test("the pad still shows the constraint after a drag", async ({ page }) => {
      await openTemplate(page);

      await canvas(page).locator("#e2e-docked").click();
      const pinRight = page
        .locator("[data-constraint-pad]")
        .getByRole("tab", { name: "Pin right" });
      await expect(pinRight).toHaveAttribute("data-state", "active");

      await dragBy(page, "e2e-docked", -50, 0);

      await canvas(page).locator("#e2e-docked").click();
      await expect(pinRight).toHaveAttribute("data-state", "active");
    });

    /**
     * `avoidStore: partial` is what collapses a whole gesture into one entry, and
     * nothing tested it before this change touched the write it guards.
     */
    /**
     * ⚠️ Guides exist **only while the mouse is down**, which is the whole reason
     * this is here: `snap-guides.test.ts` pins the geometry, but that every number
     * arrives at all depends on GrapesJS firing `dmode:active` — which it does only
     * because core's own `tlb-move` passes `guidesInfo: 1`. Nothing headless can
     * check that, and if a future GrapesJS stops doing it the overlay goes silently
     * blank with every unit test still green.
     */
    test("draws an alignment rule while a drag is snapped, and clears it after", async ({
      page,
    }) => {
      await openTemplate(page);
        await freePosition(page);

      // Both boxes in the same screen space, so aligning their left edges here
      // aligns them in the frame too — a uniform scale cancels.
      const heading = (await canvas(page).locator("#e2e-heading").boundingBox())!;
      const other = (await canvas(page).locator("#e2e-px").boundingBox())!;

      const from = {
        x: heading.x + heading.width / 2,
        y: heading.y + heading.height / 2,
      };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      // Land the left edges together: within the dragger's 5px snap offset.
      await page.mouse.move(from.x + (other.x - heading.x), from.y, {
        steps: 12,
      });

      const rules = page.locator("[data-snap-line]");
      await expect(rules.first()).toBeVisible({ timeout: 5_000 });

      await page.mouse.up();

      // And nothing is left behind: a rule that outlives its gesture is a leak.
      await expect(page.locator("[data-snap-guides]")).toHaveCount(0);
    });

    /**
     * ⚠️ **Sampled across the whole drag, and that is not belt-and-braces.**
     *
     * A single reading proves nothing here: GrapesJS matches on alternating frames,
     * so on any given frame `renderGuideInfo` may have run with nothing matched, and
     * its `hideGuidesInfo()` leaves the labels hidden whether or not we suppressed
     * anything. Written as one assertion this passed against the *unfixed* config —
     * confirmed by reverting it. Sampling every frame of the drag is what makes the
     * claim real: across a snapped gesture, at least one frame would have shown
     * GrapesJS' own label if `skipGuidesRender` were not set.
     */
    test("draws our own rules and never GrapesJS' debug labels", async ({
      page,
    }) => {
      await openTemplate(page);
        await freePosition(page);

      const heading = (await canvas(page).locator("#e2e-heading").boundingBox())!;
      const other = (await canvas(page).locator("#e2e-px").boundingBox())!;
      const aligned = other.x - heading.x;
      const from = {
        x: heading.x + heading.width / 2,
        y: heading.y + heading.height / 2,
      };

      const sample = () =>
        page.evaluate(() => ({
          ours: document.querySelectorAll("[data-snap-line]").length,
          // `skipGuidesRender` leaves core's elements in the DOM and never un-hides
          // them, so this asks what is *shown*, not what exists.
          theirs: [
            ...document.querySelectorAll(".gjs-guide-info__x, .gjs-guide-info__y"),
          ].filter((el) => (el as HTMLElement).style.display !== "none").length,
        }));

      await page.mouse.move(from.x, from.y);
      await page.mouse.down();

      let sawOurs = 0;
      let sawTheirs = 0;
      // Creep across the alignment a pixel at a time, sampling every frame.
      for (let dx = aligned - 4; dx <= aligned + 4; dx += 1) {
        await page.mouse.move(from.x + dx, from.y);
        const seen = await sample();
        sawOurs += seen.ours ? 1 : 0;
        sawTheirs += seen.theirs;
      }

      await page.mouse.up();

      expect(sawOurs).toBeGreaterThan(0);
      expect(sawTheirs).toBe(0);
    });

    test("a whole drag is one undo entry", async ({ page }) => {
      await openTemplate(page);

      const before = await boxOf(page, "#e2e-docked");
      await dragBy(page, "e2e-docked", -60, 0);
      const after = await boxOf(page, "#e2e-docked");
      expect(after.left).not.toBe(before.left);

      await page.keyboard.press("ControlOrMeta+z");

      await expect
        .poll(async () => (await boxOf(page, "#e2e-docked")).left)
        .toBeCloseTo(before.left, 0);
    });
  });
});
