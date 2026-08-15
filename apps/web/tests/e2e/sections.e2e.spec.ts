import { expect, test } from "@playwright/test";
import { asFreshClient, fixtures } from "./fixtures";

/**
 * Countdown, agenda, location and share — the four blocks that fill the rest of the
 * invitation reading order, on one published page.
 *
 * The first assertion in each group is that the page **returns 200 and the block is
 * there**, and that is the whole reason this file exists: a component type whose plugin
 * is not registered for `production` does not error, it silently degrades to a bare div,
 * and a `components` authored as an HTML string 500s the page only once somebody places
 * it. Neither is visible from a unit test.
 *
 * Everything else here is a behaviour that only exists once the serialized script has run
 * in a real browser — a computed `href`, a ticking clock, a clipboard write. Those cannot
 * be reached headlessly, which is exactly the seam these specs cover.
 */
test.describe("Invitation sections", () => {
  const sections = fixtures().sections;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("all four render on a published page", async ({ page }) => {
    const response = await page.goto(`/i/${sections.slug}`);
    expect(response?.status()).toBe(200);

    // One hook per block, so a type that degraded to a bare div is caught here rather
    // than by somebody noticing their page looks wrong.
    await expect(page.locator('[data-countdown="states"]')).toBeAttached();
    await expect(page.locator('[data-agenda="calendar"]').first()).toBeAttached();
    await expect(page.locator('[data-loc="map"]')).toBeAttached();
    await expect(page.locator('[data-share="copy"]')).toBeAttached();
    await expect(page.locator(".srg-repeat-layout")).toBeAttached();

    // No binding token survived to the page.
    const html = await page.content();
    expect(html).not.toContain("content.values");
    expect(html).not.toContain("{{");
  });

  test.describe("Repeat", () => {
    test("publishes `count` copies of its one template", async ({ page }) => {
      /**
       * The saved document holds a single template item plus a number — `toJSON` on a
       * collection emits only `firstChild`. So three copies on the page prove the type
       * was registered for `production` and its `init` reconciled them; a type missing
       * from `runtime-plugins.ts` degrades to a bare div with no error anywhere.
       */
      await page.goto(`/i/${sections.slug}`);

      const repeat = page.locator(".srg-repeat-layout");
      await expect(repeat).toBeAttached();
      await expect(repeat.locator(".srg-repeat-item")).toHaveCount(3);
    });
  });

  test.describe("Countdown", () => {
    test("counts down from the customer's date", async ({ page }) => {
      await page.goto(`/i/${sections.slug}`);

      const days = page.locator('[data-countdown="days"]');
      await expect(days).toBeVisible();
      // The fixture's date is in 2099, so this is unambiguously still counting.
      await expect(days).not.toHaveText("0");
      await expect(page.locator('[data-countdown="counting"]')).toBeVisible();
      await expect(page.locator('[data-countdown="finished"]')).toBeHidden();
    });

    test("actually ticks", async ({ page }) => {
      // The one behaviour that cannot be proven anywhere else: a static date renders
      // identically, and only a real interval makes the seconds change.
      await page.goto(`/i/${sections.slug}`);

      const seconds = page.locator('[data-countdown="seconds"]');
      const first = await seconds.textContent();
      await expect(seconds).not.toHaveText(first ?? "", { timeout: 4000 });
    });
  });

  test.describe("Agenda", () => {
    test("renders one row per entry with each row's own values", async ({ page }) => {
      await page.goto(`/i/${sections.slug}`);

      await expect(page.getByText("Akad Nikah")).toBeVisible();
      await expect(page.getByText("Resepsi")).toBeVisible();
      await expect(page.getByText("Masjid Agung")).toBeVisible();
    });

    test("computes a distinct calendar link per row", async ({ page }) => {
      await page.goto(`/i/${sections.slug}`);

      const links = page.locator('[data-agenda="calendar"]');
      await expect(links).toHaveCount(2);

      const hrefs = await links.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("href")),
      );

      // Distinct, not merely present: every href would be row 1's if the script had been
      // attached inside the repeat instead of on the block root, because `withUniqueIds`
      // skips script bodies.
      expect(new Set(hrefs).size).toBe(2);
      for (const href of hrefs) {
        expect(href).toContain("calendar.google.com");
        // 09:00 and 11:00 WIB are 02:00 and 04:00 UTC — the event's zone, not the
        // browser's, which is the whole point of the offset trait.
        expect(href).toMatch(/dates=2026111\dT0\d0000Z/);
      }

      // Row 1 has an end time, row 2 does not and falls back to the default duration.
      expect(hrefs[0]).toContain("dates=20261114T020000Z/20261114T033000Z");
      expect(hrefs[1]).toContain("dates=20261114T040000Z/20261114T060000Z");
    });
  });

  test.describe("Location", () => {
    /**
     * ⚠️ The privacy default, asserted on the wire.
     *
     * `/privacy-policy` and `/cookie-policy` both state that opening an invitation makes
     * no request to Google. If this fails, those pages have become a misrepresentation
     * and must change in the same commit.
     */
    test("contacts Google only after the guest asks", async ({ page }) => {
      const googleRequests: string[] = [];
      page.on("request", (req) => {
        if (req.url().includes("google.com")) googleRequests.push(req.url());
      });

      await page.goto(`/i/${sections.slug}`, { waitUntil: "networkidle" });

      expect(googleRequests).toEqual([]);
      await expect(page.locator('[data-loc="map"]')).not.toHaveAttribute("src", /./);
      await expect(page.getByRole("button", { name: "Tampilkan peta" })).toBeVisible();

      await page.getByRole("button", { name: "Tampilkan peta" }).click();

      await expect(page.locator('[data-loc="map"]')).toHaveAttribute(
        "src",
        /maps\.google\.com.*output=embed/,
      );
      await expect(page.getByRole("button", { name: "Tampilkan peta" })).toBeHidden();
    });

    test("computes the directions link from the address the guest can read", async ({
      page,
    }) => {
      /**
       * The **visible** address wins over the `address` trait, and this is the assertion
       * that proves it: the fixture sets the trait to "Hotel Mulia, Jakarta" while the
       * block's own address node still reads "Jl. Asia Afrika…", and the link follows the
       * node.
       *
       * That is the designed order. A guest reads the address off the page and long-presses
       * it to copy; a link that took them somewhere else would be worse than no link, and
       * the trait exists only as a fallback for a field the customer cleared.
       */
      await page.goto(`/i/${sections.slug}`);

      const shown = (
        await page.locator('[data-loc="address"]').textContent()
      )!.trim();
      expect(shown).not.toBe("");

      const link = page.locator('[data-loc="directions"]');
      await expect(link).toHaveAttribute(
        "href",
        `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(shown)}`,
      );

      // The page URL is a capability when it carries `?to=`, so the outbound link must
      // not leak it.
      await expect(link).toHaveAttribute("rel", /noreferrer/);
    });
  });

  test.describe("Share", () => {
    /**
     * The load-bearing test of this file.
     *
     * A guest's `?to=` code lets whoever holds it read that guest's name and reply on
     * their behalf. A Share button that forwarded the current URL would hand that to
     * every member of the group chat it was pasted into.
     */
    test("copies the general link, never the guest's capability code", async ({
      browser,
    }) => {
      const anon = await browser.newContext({
        ...asFreshClient("sections-share"),
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const page = await anon.newPage();

      const paid = fixtures().paid;
      const code = paid.guestCodes[0]!;

      // Opened *with* a code, which is the case that must not leak.
      await page.goto(`/i/${sections.slug}?to=${code}`);
      await page.getByRole("button", { name: "Salin Tautan" }).click();
      await expect(page.getByText("Tautan disalin")).toBeVisible();

      const copied = await page.evaluate(() => navigator.clipboard.readText());
      const origin = new URL(page.url()).origin;

      expect(copied).toBe(`${origin}/i/${sections.slug}`);
      expect(copied).not.toContain("to=");
      expect(copied).not.toContain(code);

      await anon.close();
    });

    test("hands WhatsApp the same code-free link", async ({ page }) => {
      const code = fixtures().paid.guestCodes[0]!;
      await page.goto(`/i/${sections.slug}?to=${code}`);

      const href = await page
        .locator('[data-share="whatsapp"]')
        .getAttribute("href");

      expect(href).toContain("https://wa.me/?text=");
      const text = decodeURIComponent(href!.split("text=")[1]!);
      expect(text).toContain(`/i/${sections.slug}`);
      expect(text).not.toContain("to=");
      expect(text).not.toContain(code);
    });
  });
});
