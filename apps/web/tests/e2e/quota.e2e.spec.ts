import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The free tier.
 *
 * The thing worth asserting is that this is a *different surface*, not a
 * disabled one. A plan with `maxGuests: 0` gets no saved list — and no cap
 * either: type a name, open WhatsApp, repeat, forever. Rendering "0 guests
 * allowed" over a greyed-out table would describe a feature they have as one
 * they have run out of, and would be the kind of un-backed claim the project's
 * standing rule about public pages exists to prevent.
 */
test.describe("Free plan guest surface", () => {
  const free = fixtures().free;

  // This spec is the one place the default signed-in identity is wrong: the
  // difference under test *is* which plan the team is on.
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    // By placeholder and input type, not by label: the login form's fields share
    // one accessible name ("Email or Username Password"), so `getByLabel(/password/i)`
    // resolves to the *username* box and silently types the password into it.
    await page.getByPlaceholder(/member@example\.com/i).fill(free.username);
    await page.locator('input[type="password"]').fill("changeme");
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  });

  test("offers quick send instead of a guest list, and says why", async ({
    page,
  }) => {
    await page.goto(`/invitations/edit/${free.invitationId}`);
    await page.getByRole("tab", { name: "Guests" }).click();

    await expect(page.getByText(/does not include a saved guest list/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "See plans" })).toBeVisible();

    // No table, no import — and no "add guest" that would fail on submit.
    await expect(page.getByRole("button", { name: "Add guest" })).toHaveCount(0);
    await expect(page.getByTestId("quick-send")).toBeVisible();
  });

  test("still produces a personalised WhatsApp link", async ({ page }) => {
    await page.goto(`/invitations/edit/${free.invitationId}`);
    await page.getByRole("tab", { name: "Guests" }).click();

    const quick = page.getByTestId("quick-send");
    await quick.getByPlaceholder("Guest name").fill("Pak Hasan");
    await quick.getByPlaceholder("0812 3456 7890").fill("081234567890");

    // The composer renders the same template the paid tier uses, so the preview
    // must already show the typed name substituted.
    await expect(page.getByText("Kepada Yth. Pak Hasan")).toBeVisible();

    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      quick.getByRole("button", { name: /open whatsapp/i }).click(),
    ]);

    // Asserted on the number and the text, not on the `wa.me` host: that short
    // link 302s to `api.whatsapp.com/send/?phone=…`, so by the time the popup has
    // a URL the host is gone. What must survive the hop is the msisdn — the
    // leading `0` replaced by `62`, which is the difference between reaching Pak
    // Hasan and reaching nobody — and the personalised message.
    const opened = decodeURIComponent(popup.url());
    expect(opened).toContain("6281234567890");
    expect(opened.replace(/\+/g, " ")).toContain("Kepada Yth. Pak Hasan");
    await popup.close();
  });
});
