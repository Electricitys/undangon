import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The Lottie block, in a real browser, on the real published route.
 *
 * ## What only a browser can settle
 *
 * This is the one block whose artwork genuinely depends on JavaScript: it needs
 * a 46 KB third-party player fetched from `/vendor/`. ADR 0015's rule is that a
 * page whose script never runs must still render complete — so the still poster
 * is markup, and the runtime only ever *replaces* it. Whether that actually
 * holds is a claim about a rendering engine, not about a string.
 *
 * The unit suite pins the stylesheet (`opacity: 0` appears only behind a
 * runtime-written state) and the serialized runtime (it parses). Neither can say
 * whether the player is reached, whether the poster survives with scripting off,
 * or whether the page pays for a player it does not use.
 */
test.describe("Lottie on a published invitation", () => {
  const lottie = fixtures().lottie;

  // A published invitation is read by strangers, not by its owner.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ships its stylesheet and its script, and the script comes first", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${lottie.slug}`)).text();

    expect(html).toContain('data-srg-lottie=""');
    expect(html).toContain(`data-srg-lottie-src="${lottie.assetUrl}"`);
    expect(html).toContain("/vendor/lottie_light.min.js");

    // Before the markup, for the same reason animation's and the loader's are.
    const scriptAt = html.indexOf("srgLottieRuntime");
    const blockAt = html.indexOf('data-srg-lottie=""');
    expect(scriptAt).toBeGreaterThanOrEqual(0);
    expect(blockAt).toBeGreaterThan(scriptAt);
  });

  test("fetches the player, renders the animation, and lifts the poster", async ({
    page,
  }) => {
    const requested: string[] = [];
    page.on("request", (req) => requested.push(req.url()));

    await page.goto(`/i/${lottie.slug}`);
    const block = page.locator("[data-srg-lottie]");

    // Only the runtime writes this, and only after the player has drawn a first
    // frame — so it is proof of a render, not merely of a script having run.
    await expect(block).toHaveAttribute("data-srg-lottie-state", "ready");
    await expect(block.locator("[data-srg-lottie-mount] svg")).toBeVisible();

    expect(requested.some((url) => url.endsWith("/vendor/lottie_light.min.js"))).toBe(
      true,
    );
    expect(requested.some((url) => url.endsWith(lottie.assetUrl))).toBe(true);

    // The still steps aside only once there is something over it.
    await expect(block.locator("[data-srg-lottie-poster]")).toHaveCSS("opacity", "0");
  });

  /**
   * **The test this feature exists to keep passing.**
   *
   * A published page is injected with `dangerouslySetInnerHTML`, and a blocked
   * or failed player is not hypothetical — it is an ad blocker, a corporate
   * proxy, or a `vendor-lottie` build step that did not run. The outcome has to
   * be a still illustration, never an empty box on somebody's wedding day.
   */
  test.describe("with no JavaScript at all", () => {
    test.use({ javaScriptEnabled: false });

    test("still renders the artwork and the rest of the page", async ({ page }) => {
      await page.goto(`/i/${lottie.slug}`);

      const poster = page.locator("[data-srg-lottie-poster]");
      await expect(poster).toBeVisible();
      await expect(poster).toHaveCSS("opacity", "1");
      // Nothing wrote a state, so nothing could have hidden it.
      await expect(page.locator("[data-srg-lottie]")).not.toHaveAttribute(
        "data-srg-lottie-state",
        "ready",
      );

      await expect(page.locator("text=Below The Animation")).toBeVisible();
    });
  });

  /**
   * Honouring the setting is also what saves the guest the entire download —
   * the poster is already a complete rendering of the artwork.
   */
  test.describe("with reduced motion", () => {
    // `contextOptions`, matching `animation.e2e.spec.ts` — the flat
    // `reducedMotion` fixture is not in this Playwright version's test options.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    test("never fetches the player", async ({ page }) => {
      const requested: string[] = [];
      page.on("request", (req) => requested.push(req.url()));

      await page.goto(`/i/${lottie.slug}`);
      await expect(page.locator("[data-srg-lottie-poster]")).toBeVisible();
      // Give the runtime every chance to misbehave before asserting a negative.
      await page.waitForTimeout(1500);

      expect(requested.some((url) => url.includes("lottie_light.min.js"))).toBe(false);
      await expect(page.locator("[data-srg-lottie]")).not.toHaveAttribute(
        "data-srg-lottie-state",
        "ready",
      );
    });
  });

  /**
   * `collectLottieAssets` returns `null` for markup with no animation, so every
   * other invitation on the platform publishes exactly as it did before this
   * feature existed. Asserted against a real fixture rather than a string,
   * because the thing that would break it is a stray `data-srg-lottie` in some
   * unrelated block's markup.
   */
  test("costs a page without one nothing", async ({ request }) => {
    const html = await (await request.get(`/i/${fixtures().loader.slug}`)).text();

    expect(html).not.toContain("srgLottieRuntime");
    expect(html).not.toContain("lottie_light.min.js");
  });
});
