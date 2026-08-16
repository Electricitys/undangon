import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The loading screen, in a real browser, on the real published route.
 *
 * ## What only a browser can settle
 *
 * The overlay is **markup that covers the page by existing**, and the reveal is
 * **CSS on a timer that needs no JavaScript**. Both halves of that are claims
 * about a rendering engine, not about a string — a unit test can assert the
 * stylesheet contains a keyframe, but only a browser can say whether the page
 * ends up readable.
 *
 * The first implementation passed every unit test and was badly broken here: the
 * script is emitted *before* the markup it governs, so its initial
 * `querySelectorAll` found nothing, it returned early, and it never dismissed —
 * leaving the `load` animation behind it gated at `pending`, which is to say
 * **invisible**, forever. Hence the third test.
 */
test.describe("loading screen on a published invitation", () => {
  const loader = fixtures().loader;

  // A published invitation is read by strangers, not by its owner.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ships its stylesheet and its script, and the script comes first", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${loader.slug}`)).text();

    expect(html).toContain("data-srg-loader");
    expect(html).toContain("srg-loader-failsafe");

    // Before the markup, for the same no-flash reason as animation's. Emitted at
    // the end — which is where GrapesJS puts component scripts — the sections
    // above the overlay would paint before it existed.
    const scriptAt = html.indexOf("srgLoaderRuntime");
    const overlayAt = html.indexOf('data-srg-loader=""');
    expect(scriptAt).toBeGreaterThanOrEqual(0);
    expect(overlayAt).toBeGreaterThan(scriptAt);
  });

  test("covers the page, then lifts and stops taking taps", async ({ page }) => {
    await page.goto(`/i/${loader.slug}`);
    const overlay = page.locator("[data-srg-loader]");

    // A live runtime took ownership, which is what disarms the CSS failsafe.
    await expect(overlay).toHaveAttribute("data-srg-loader-armed", "");

    await expect(overlay).toHaveAttribute("data-srg-loader-state", "done");
    // `opacity: 0` alone would still swallow every tap on the invitation.
    await expect(overlay).toHaveCSS("visibility", "hidden");
    await expect(overlay).toHaveCSS("pointer-events", "none");
  });

  /**
   * The contract with the animation runtime, which has no code of its own on
   * either side — the loader carries `.srg-dialog` + `data-open`, and the
   * animation gate already watches exactly that.
   *
   * Both halves matter. Firing early would burn the entrance behind an opaque
   * splash; never firing at all would leave it invisible.
   */
  test("holds animations behind the splash, then releases them", async ({
    page,
  }) => {
    await page.goto(`/i/${loader.slug}`);

    const animated = page.locator("text=Behind The Splash");
    await expect(animated).toHaveAttribute("data-anim-state", "idle");
    await expect(animated).toBeVisible();
    await expect(animated).toHaveCSS("opacity", "1");

    // The gate closed, which is what released it.
    await expect(page.locator("[data-srg-loader]")).toHaveAttribute(
      "data-open",
      "false",
    );
  });

  /**
   * The safety property, and the reason the reveal is a CSS animation rather
   * than a `setTimeout`: a timer is JavaScript, and JavaScript is the thing
   * being insured against.
   *
   * With no script the animation runtime does not run either, so nothing is ever
   * stamped `pending` and the content underneath was never hidden — the page is
   * whole the moment the overlay stops covering it. The cost is honest and
   * stated: a JS-disabled guest looks at the splash for 15 seconds.
   */
  test("still reveals the invitation with JavaScript disabled", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();
    await page.goto(`/i/${loader.slug}`);

    const overlay = page.locator("[data-srg-loader]");
    // Nothing armed it, so the failsafe is the only thing running.
    await expect(overlay).not.toHaveAttribute("data-srg-loader-armed", "");
    await expect(overlay).toHaveCSS("visibility", "visible");

    // The content was never hidden — only covered.
    const animated = page.locator("text=Behind The Splash");
    await expect(animated).not.toHaveAttribute("data-anim-state", "pending");
    await expect(animated).toHaveCSS("opacity", "1");

    // And the cover comes off on its own. 20s to clear the 15s failsafe.
    await expect(overlay).toHaveCSS("visibility", "hidden", { timeout: 20_000 });

    await context.close();
  });
});
