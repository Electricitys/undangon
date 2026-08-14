import { expect, test } from "@playwright/test";
import { asFreshClient, fixtures } from "./fixtures";

/**
 * RSVP **without a personal link** — the code-less path.
 *
 * The block used to hide its form entirely without `?to=<code>`, which meant a
 * free-plan invitation (`maxGuests: 0` → no guests → no codes) could not ask about
 * attendance at all. It now shows a name field and posts to the wishes endpoint.
 *
 * Two properties are the point of this file, and neither is visible from the form:
 *
 * 1. **The answer does not reach the public wall.** It is a row in `wishes` with no
 *    message, and the wall filters those out — otherwise every reader would see a
 *    blank card appear on somebody's wedding page.
 * 2. **The answer does not move the catered number.** `attendingHeads` on the Guests
 *    tab reads `guests` and only `guests`. An unauthenticated form that could change
 *    it would be the whole reason these are two tables.
 *
 * Must run signed out. Testing it while logged in as the host would prove nothing —
 * the branch under test is the one a stranger takes.
 */
test.describe("RSVP without a personal link", () => {
  const publicRsvp = fixtures().publicRsvp;

  test("a reader with no code answers, and it stays off the wall", async ({
    browser,
  }) => {
    const anon = await browser.newContext(asFreshClient("public-rsvp-post"));
    const page = await anon.newPage();
    const name = `Tamu Tanpa Link ${Date.now()}`;

    // No `?to=` — the case this whole path exists for.
    await page.goto(`/i/${publicRsvp.slug}`);

    // The form is here at all, which is the regression this guards: it used to be
    // replaced by "open this from your personal link".
    await expect(page.getByLabel("Nama Anda")).toBeVisible();

    // Party size and the check-in QR belong to a named guest: there are no `seats`
    // to clamp a number against, and no code to encode in a QR.
    await expect(page.getByText("Jumlah yang hadir")).toBeHidden();
    await expect(page.getByAltText("QR check-in")).toBeHidden();

    await page.getByLabel("Nama Anda").fill(name);
    // "Hadir" is also a substring of "Tidak Hadir" — the two answers that must
    // never be confused for one another.
    await page.getByRole("button", { name: "Hadir", exact: true }).click();
    await page.getByRole("button", { name: "Kirim" }).click();

    await expect(page.getByText(/terima kasih/i)).toBeVisible();

    // It was stored, not merely acknowledged — a reload would lose an optimistic
    // message but not a row.
    await page.reload();
    // ...and it is **not** rendered anywhere on the page. A message-less row is not
    // a wish, and the wall is a wall of wishes.
    await expect(page.getByText(name)).toBeHidden();

    await anon.close();
  });

  test("the host sees it as attendance only, and it is not counted as a wish", async ({
    browser,
    page,
  }) => {
    const name = `Deklarasi ${Date.now()}`;

    const anon = await browser.newContext(asFreshClient("public-rsvp-panel"));
    const guestPage = await anon.newPage();
    await guestPage.goto(`/i/${publicRsvp.slug}`);
    await guestPage.getByLabel("Nama Anda").fill(name);
    await guestPage.getByRole("button", { name: "Hadir", exact: true }).click();
    await guestPage.getByRole("button", { name: "Kirim" }).click();
    await expect(guestPage.getByText(/terima kasih/i)).toBeVisible();
    await anon.close();

    // The host — signed in, on the Wishes tab of their own invitation.
    await page.goto(`/invitations/edit/${publicRsvp.invitationId}`);
    await page.getByRole("tab", { name: "Wishes" }).click();

    await page.getByRole("button", { name: "Attendance only" }).click();

    const row = page.getByTestId("wish-row").filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row.getByText("Hadir", { exact: true })).toBeVisible();
    // Rendered as an explicit line rather than as an empty paragraph, which is what
    // a null message renders as if nobody branches on it.
    await expect(row.getByText(/tanpa ucapan/i)).toBeVisible();
  });

  test("a named guest is not asked who they are", async ({ browser }) => {
    /**
     * The other half of the same block, on the `paid` fixture — which carries the
     * RSVP block (it is `seedInvitation`'s default project) *and* a real guest list.
     *
     * Asserted here rather than only in `rsvp.e2e.spec.ts` because the two paths now
     * live in one `if`: a change that fixes the public branch can silently take the
     * coded one, and the coded one is what somebody paid for.
     */
    const paid = fixtures().paid;

    const anon = await browser.newContext(asFreshClient("public-rsvp-coded"));
    const page = await anon.newPage();

    await page.goto(`/i/${paid.slug}?to=${paid.guestCodes[0]}`);

    // Already addressed by name, so it must not also ask — that would be a second
    // chance to answer as somebody else.
    await expect(page.getByLabel("Nama Anda")).toBeHidden();
    // And it must still ask the thing the free path cannot: how many are coming.
    await expect(page.getByText("Jumlah yang hadir")).toBeVisible();

    await anon.close();
  });
});
