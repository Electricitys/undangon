import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The Guests tab: adding a guest, and importing a list.
 *
 * The assertion that earns its keep is the *code*. Everything downstream — the
 * personalised link, RSVP, check-in — is that one unguessable string, and it is
 * generated server-side and never sent by the client. A UI that silently dropped
 * it would leave a list of names that looked right and worked for nothing.
 */
test.describe("Guest list", () => {
  const paid = fixtures().paid;

  test.beforeEach(async ({ page }) => {
    await page.goto(`/invitations/edit/${paid.invitationId}`);
    await page.getByRole("tab", { name: "Guests" }).click();
  });

  test("shows the seeded guests with their RSVP state", async ({ page }) => {
    await expect(page.getByTestId("guest-row")).toHaveCount(2);
    // Scoped to a row: the composer previews the same name and the send list
    // repeats it, so an unscoped text match is ambiguous by design rather than
    // by accident.
    await expect(
      page.getByTestId("guest-row").filter({ hasText: "Budi Santoso" }),
    ).toHaveCount(1);
    // Nobody has answered yet, so the summary must not imply anyone has.
    await expect(page.getByText("No reply yet").first()).toBeVisible();
  });

  test("adds a guest, and gives them a personal link", async ({ page }) => {
    const name = `Citra ${Date.now()}`;

    await page.getByRole("button", { name: "Add guest" }).click();
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("Phone").fill("081299998888");
    await page.getByRole("button", { name: "Add guest" }).last().click();

    await expect(
      page.getByTestId("guest-row").filter({ hasText: name }),
    ).toHaveCount(1);
    await expect(page.getByTestId("guest-row")).toHaveCount(3);

    // The link is what the guest actually receives. Read it out of the clipboard
    // rather than trusting the button, and assert it carries a `?to=` code.
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page
      .getByTestId("guest-row")
      .filter({ hasText: name })
      .getByTitle("Copy personal link")
      .click();

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`/i/${paid.slug}?to=`);
    expect(copied.split("?to=")[1]?.length).toBeGreaterThan(8);
  });

  test("imports a pasted list in one go", async ({ page }) => {
    const before = await page.getByTestId("guest-row").count();
    const tag = Date.now();

    await page.getByRole("button", { name: "Import list" }).click();
    await page
      .getByLabel("Guest list")
      .fill(
        `Dewi ${tag}, 08111000111, Keluarga\nEko ${tag}, 08111000222\n\nFajar ${tag}`,
      );

    // The parser reports what it understood before anything is sent — a host
    // pasting a spreadsheet needs to see that "3" before committing.
    await expect(page.getByText("3 guests ready")).toBeVisible();
    await page.getByRole("button", { name: /^Import/ }).click();

    await expect(page.getByTestId("guest-row")).toHaveCount(before + 3);
    await expect(
      page.getByTestId("guest-row").filter({ hasText: `Fajar ${tag}` }),
    ).toHaveCount(1);
  });
});
