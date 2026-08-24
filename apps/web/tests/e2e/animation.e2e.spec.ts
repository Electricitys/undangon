import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * Motion on a published page — and, more importantly, the absence of motion
 * never costing anybody the page itself.
 *
 * An entrance animation works by holding an element at frame 0, which is the
 * invisible one. That makes this the one feature in the product where a
 * half-working deploy does not degrade to "looks plainer" but to **a blank
 * wedding invitation**, discovered by the customer after they hit publish. Three
 * of the tests below exist for that failure mode alone: no JavaScript, reduced
 * motion, and the runtime never reaching the page.
 *
 * The design is meant to make those cases structurally impossible — nothing is
 * hidden by static CSS, only by a `data-anim-state` the runtime writes — but
 * "structurally impossible" is a claim, and this is where it gets checked
 * against a real browser.
 */
test.describe("animation on a published invitation", () => {
  const animation = fixtures().animation;

  // A published invitation is read by strangers, not by its owner.
  test.use({ storageState: { cookies: [], origins: [] } });

  const onLoad = "text=Right Away";
  const onScroll = "text=Scrolled Into View";

  test("publishes the attributes and only the CSS they need", async ({
    request,
  }) => {
    const res = await request.get(`/i/${animation.slug}`);
    expect(res.status()).toBe(200);

    const html = await res.text();

    expect(html).toContain('data-anim-in="rise"');
    expect(html).toContain('data-anim-in-opts="d:150"');
    // Rise and Fade share the page; Ken Burns is not on it and costs it nothing.
    expect(html).toContain("@keyframes srg-anim-move");
    expect(html).toContain("@keyframes srg-anim-fade");
    expect(html).not.toContain("srg-anim-kenburns");
  });

  /**
   * ⚠️ The dominoes, on a **plain container** — not a repeat.
   *
   * The runtime has always been able to do this; the panel was the thing that
   * only offered it on repeats ([ADR 0046]). Read from computed style rather than
   * from the `--ain-dl` custom property: the property is the mechanism, the
   * computed delay is the promise, and only one of those is worth pinning.
   *
   * The claim is the **ordering**, never the exact milliseconds. `applyStagger`
   * compresses the interval when the tail would run long, so asserting `0 / 120 /
   * 240` would pin a cap rather than a behaviour.
   */
  test("staggers a plain container's children, one interval apart", async ({
    page,
  }) => {
    await page.goto(`/i/${animation.slug}`);
    await expect(page.locator("#e2e-stagger-1")).toBeAttached({
      timeout: 60_000,
    });

    const delays = await page.evaluate(() =>
      ["#e2e-stagger-1", "#e2e-stagger-2", "#e2e-stagger-3"].map((id) =>
        parseFloat(
          getComputedStyle(document.querySelector(id)!).animationDelay,
        ),
      ),
    );

    expect(delays[0]).toBe(0);
    expect(delays[1]).toBeGreaterThan(delays[0]!);
    expect(delays[2]).toBeGreaterThan(delays[1]!);
    // Evenly spaced: the interval is one number the designer set once.
    expect(delays[2]! - delays[1]!).toBeCloseTo(delays[1]! - delays[0]!, 3);
  });

  test("emits the runtime before the markup it governs", async ({ request }) => {
    // Prepended on purpose: the runtime stamps each element as the parser
    // produces it, so nothing is ever seen and then hidden. Emitting it at the
    // end — where GrapesJS puts component scripts — would guarantee that flash.
    const html = await (await request.get(`/i/${animation.slug}`)).text();

    const runtimeAt = html.indexOf("data-anim-ready");
    const contentAt = html.indexOf("Scrolled Into View");
    expect(runtimeAt).toBeGreaterThan(-1);
    expect(runtimeAt).toBeLessThan(contentAt);
  });

  test("puts the animation CSS after the project's own rules", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${animation.slug}`)).text();
    const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";

    // The animation sheet only ever sets custom properties and `animation-*`, so
    // coming last costs a designer nothing — but a future rule that touched
    // anything else would silently start beating the Style Manager, and this is
    // where that would be noticed.
    expect(style.indexOf("@layer utilities")).toBeLessThan(
      style.indexOf("@keyframes srg-anim-"),
    );
  });

  test("arrives when the guest scrolls to it", async ({ page }) => {
    await page.goto(`/i/${animation.slug}`);

    // The `load` element plays immediately and settles.
    await expect(page.locator(onLoad)).toHaveAttribute("data-anim-state", "idle");

    // The one below the fold is still waiting — held at frame 0, i.e. invisible.
    const below = page.locator(onScroll);
    await expect(below).toHaveAttribute("data-anim-state", "pending");
    await expect(below).not.toBeInViewport();

    // Centred, not `scrollIntoViewIfNeeded` — that scrolls the least it can get
    // away with, which parks the element in the bottom 12% the observer
    // deliberately ignores. A guest scrolling to read something puts it on
    // screen, not one pixel over the edge; this asks for the same thing.
    await below.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(below).toHaveAttribute("data-anim-state", "idle");
    await expect(below).toBeVisible();
    await expect(below).toHaveCSS("opacity", "1");
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("renders a complete, readable page", async ({ page }) => {
      // The whole safety property in one assertion. If a rule that hides an
      // element ever escapes into static CSS, this is the test that fails —
      // and it fails here rather than on somebody's wedding day.
      await page.goto(`/i/${animation.slug}`);

      await expect(page.locator(onLoad)).toBeVisible();
      await expect(page.locator(onLoad)).toHaveCSS("opacity", "1");

      const below = page.locator(onScroll);
      await expect(below).toHaveCount(1);
      await expect(below).not.toHaveAttribute("data-anim-state", /.*/);
      await below.scrollIntoViewIfNeeded();
      await expect(below).toBeVisible();
      await expect(below).toHaveCSS("opacity", "1");
    });
  });

  test.describe("with reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("shows everything at once and animates nothing", async ({ page }) => {
      await page.goto(`/i/${animation.slug}`);

      // The runtime returns before it touches the document, so no element is
      // ever stamped — the page is simply static.
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-anim-ready",
        /.*/,
      );
      await expect(page.locator(onLoad)).toBeVisible();

      const below = page.locator(onScroll);
      await below.scrollIntoViewIfNeeded();
      await expect(below).toBeVisible();
      await expect(below).toHaveCSS("opacity", "1");
    });
  });
});
