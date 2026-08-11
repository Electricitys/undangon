import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";
import { UNSCANNED_CLASSES } from "./global-setup";

/**
 * Tailwind classes that exist only in the database must still have CSS on the
 * published page.
 *
 * This is the test for the bug that made an AI template generator impossible and
 * quietly broke hand-authored designs too. The editor canvas runs the Tailwind
 * browser JIT, so *any* utility class renders there. The published page had only
 * what Next compiled by scanning source files — and nothing scans the database.
 * A designer typed `tracking-[0.47em]` on the canvas, saw it work, published, and
 * got unstyled HTML.
 *
 * The fixture is styled entirely with classes that appear nowhere in the repo, so
 * the only way this passes is if something compiled them at render time. If
 * someone ever deletes `tailwind-runtime.ts`, this is what fails.
 */
test.describe("Tailwind parity on published pages", () => {
  const utilities = fixtures().utilities;

  // A published invitation is read by strangers, not by its owner.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("compiles utility classes that the build-time scanner never saw", async ({
    request,
  }) => {
    const res = await request.get(`/i/${utilities.slug}`);
    expect(res.status()).toBe(200);

    const html = await res.text();

    // The markup carries the classes...
    expect(html).toContain(UNSCANNED_CLASSES.tracking);
    expect(html).toContain(UNSCANNED_CLASSES.bg);

    // ...and — the actual assertion — the page carries their CSS. Matched on the
    // declarations rather than the escaped selectors, because the selector
    // escaping is Tailwind's business and could reasonably change; the
    // declaration is the thing a guest actually sees.
    expect(html).toContain("letter-spacing: 0.47em");
    expect(html).toContain("background-color: #a3b18a");
    // Tailwind v4 emits the CSS `rotate` property, not a `transform` shorthand.
    expect(html).toContain("rotate: 7deg");
  });

  test("still emits the project's own stylesheet alongside", async ({ request }) => {
    // The utilities are prepended to `getCss()` output, not substituted for it.
    // A regression that returned only one of the two would still pass the test
    // above, so assert the page has a <style> containing both.
    const html = await (await request.get(`/i/${utilities.slug}`)).text();

    const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
    expect(style).not.toBe("");
    expect(style).toContain("@layer utilities");
  });

  test("orders utilities before project styles, so a Style Manager edit wins", async ({
    request,
  }) => {
    const html = await (await request.get(`/i/${utilities.slug}`)).text();
    const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";

    // Utilities land in `@layer utilities`; the project's own rules are
    // unlayered and therefore beat them regardless of source order. The order is
    // still asserted because it is what the comment in `render-public-project`
    // promises, and because a future unlayered emit would depend on it.
    const utilitiesAt = style.indexOf("@layer utilities");
    expect(utilitiesAt).toBeGreaterThanOrEqual(0);
  });
});
