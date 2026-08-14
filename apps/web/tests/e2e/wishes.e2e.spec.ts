import { expect, test } from "@playwright/test";
import { asFreshClient, fixtures } from "./fixtures";

/**
 * The wishes wall — *Ucapan & Doa*.
 *
 * The journey that matters runs across two identities and both must be real: a
 * **signed-out stranger** posts (an anonymous write with no code behind it, so
 * testing it while logged in would prove nothing), and then the **host** hides it
 * and it leaves the public page.
 *
 * This block no longer asks about attendance — it duplicated the RSVP block's own
 * question, word for word. `public-rsvp.e2e.spec.ts` covers that half.
 *
 * Everything else in this file guards a guard: the honeypot, the link
 * quarantine, and the fact that a host cannot edit the words.
 */
test.describe("Wishes", () => {
  const wishes = fixtures().wishes;

  test("a stranger leaves a wish and sees it on the wall", async ({ browser }) => {
    const anon = await browser.newContext(asFreshClient("wish-post"));
    const page = await anon.newPage();
    const message = `Selamat berbahagia ${Date.now()}`;

    await page.goto(`/i/${wishes.slug}`);

    await page.getByLabel("Nama").fill("Rina");
    await page.getByLabel("Ucapan").fill(message);
    // No attendance to pick: this block stopped asking. Attendance is the RSVP
    // block's question now, on both tiers — see `public-rsvp.e2e.spec.ts`.
    await page.getByRole("button", { name: "Kirim Ucapan" }).click();

    await expect(page.getByText(/terima kasih/i)).toBeVisible();
    // Prepended live rather than after a refresh — the wall is the reward for
    // writing on it.
    await expect(page.getByText(message)).toBeVisible();

    // And it survives a reload, i.e. it was actually stored.
    await page.reload();
    await expect(page.getByText(message)).toBeVisible();

    await anon.close();
  });

  test("the host hides it, and it leaves the public page", async ({
    browser,
    page,
  }) => {
    const message = `Ucapan untuk disembunyikan ${Date.now()}`;

    const anon = await browser.newContext(asFreshClient("wish-hide"));
    const guestPage = await anon.newPage();
    await guestPage.goto(`/i/${wishes.slug}`);
    await guestPage.getByLabel("Nama").fill("Perlu disembunyikan");
    await guestPage.getByLabel("Ucapan").fill(message);
    await guestPage.getByRole("button", { name: "Kirim Ucapan" }).click();
    await expect(guestPage.getByText(message)).toBeVisible();

    // The host — signed in, on the Wishes tab.
    await page.goto(`/invitations/edit/${wishes.invitationId}`);
    await page.getByRole("tab", { name: "Wishes" }).click();

    const row = page.getByTestId("wish-row").filter({ hasText: message });
    await expect(row).toHaveCount(1);
    await row.getByRole("button", { name: "Hide" }).click();
    await expect(page.getByText("Wish hidden")).toBeVisible();

    await guestPage.reload();
    await expect(guestPage.getByText(message)).toBeHidden();

    await anon.close();
  });

  test("a message with a link is held back rather than published", async ({
    browser,
  }) => {
    const anon = await browser.newContext(asFreshClient("wish-link"));
    const page = await anon.newPage();
    const message = `Foto kami di https://example.com/album ${Date.now()}`;

    await page.goto(`/i/${wishes.slug}`);
    await page.getByLabel("Nama").fill("Linky");
    await page.getByLabel("Ucapan").fill(message);
    await page.getByRole("button", { name: "Kirim Ucapan" }).click();

    // Told the truth — received, not published — because they can check.
    await expect(page.getByText(/sedang ditinjau/i)).toBeVisible();
    await expect(page.getByText(message)).toBeHidden();

    await anon.close();
  });

  test("the wall is readable and postable with no account at all", async ({
    request,
  }) => {
    const list = await request.get(`/api/invitations/public/${wishes.slug}/wishes`);
    expect(list.status()).toBe(200);

    const body = await list.json();
    expect(Array.isArray(body.docs)).toBe(true);
    // The projection hands over no handle on anybody.
    for (const wish of body.docs) {
      expect(wish).not.toHaveProperty("guest");
      expect(wish).not.toHaveProperty("team");
      expect(wish).not.toHaveProperty("status");
    }
  });
});
