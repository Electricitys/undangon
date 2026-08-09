import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The journey the whole feature exists for: a guest opens their own link,
 * answers, and the host sees it.
 *
 * Runs in a **fresh anonymous context**, not the signed-in one every other spec
 * inherits. That is the point — the RSVP endpoint is the first anonymous write
 * in this system, and a test that answered while logged in would prove nothing
 * about the path a real guest takes.
 */
test.describe("RSVP", () => {
  const paid = fixtures().paid;
  const code = paid.guestCodes[0]!;

  test("greets the guest by name and records their answer", async ({
    browser,
    page,
  }) => {
    const anon = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const guestPage = await anon.newPage();

    await guestPage.goto(`/i/${paid.slug}?to=${code}`);

    // The RSVP block resolves the guest client-side from `data-guest-code`, so
    // the greeting appearing at all proves the whole chain: the wrapper
    // attribute, the public guest endpoint, and the block's own script.
    await expect(guestPage.getByText("Budi Santoso")).toBeVisible();

    // `exact`, because the accessible-name match is a substring by default and
    // "Hadir" is also inside "Tidak Hadir" — the two answers that must never be
    // confused for one another.
    await guestPage.getByRole("button", { name: "Hadir", exact: true }).click();
    await guestPage.getByRole("button", { name: "Kirim" }).click();
    await expect(guestPage.getByText(/sudah kami terima/i)).toBeVisible();

    await anon.close();

    // …and the host sees it, which is the half that makes it a feature rather
    // than a form.
    await page.goto(`/invitations/edit/${paid.invitationId}`);
    await page.getByRole("tab", { name: "Guests" }).click();

    await expect(
      page.getByTestId("guest-row").filter({ hasText: "Budi Santoso" }).getByText("Attending"),
    ).toBeVisible();
  });

  test("shows a returning guest the answer they already gave", async ({
    browser,
  }) => {
    const anon = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const guestPage = await anon.newPage();

    await guestPage.goto(`/i/${paid.slug}?to=${code}`);

    // Re-submitting because the first attempt gave no visible feedback is the
    // commonest way an RSVP gets sent four times from a phone with two bars.
    await expect(guestPage.getByText(/sudah konfirmasi/i)).toBeVisible();

    await anon.close();
  });
});
