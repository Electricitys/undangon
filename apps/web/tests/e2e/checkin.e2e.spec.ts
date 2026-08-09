import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The door.
 *
 * Driven through **manual code entry**, not the camera. That is not a compromise
 * for the test's sake — it is the path the product guarantees works, because
 * `BarcodeDetector` is not in every browser, cameras need HTTPS and a permission
 * prompt, and venues are dark. Faking a camera device would test the one path
 * that is allowed to be unavailable.
 *
 * Runs signed out, because an usher has no account. That is the whole design:
 * the unguessable code in the URL is the credential, so nobody has to be added to
 * the team and no paid seat is consumed.
 */
test.describe("QR check-in", () => {
  const paid = fixtures().paid;

  test.use({ storageState: { cookies: [], origins: [] } });

  test("checks a guest in, and reports a repeat scan as information", async ({
    page,
  }) => {
    await page.goto(`/checkin/${paid.checkinCode}`);

    await expect(page.getByText(/of \d+ arrived/)).toBeVisible();

    await page.getByTestId("guest-code-input").fill(paid.guestCodes[1]!);
    await page.getByRole("button", { name: "Check in" }).click();

    const result = page.getByTestId("scan-result");
    await expect(result).toContainText("Ayu Lestari");
    await expect(page.getByTestId("scan-status")).toContainText("Checked in");

    // Two ushers, a hesitant guest, a phone that did not obviously succeed: a
    // second scan is the normal case and must never read as an error, or an
    // usher turns a real guest away.
    await page.getByTestId("guest-code-input").fill(paid.guestCodes[1]!);
    await page.getByRole("button", { name: "Check in" }).click();

    await expect(page.getByTestId("scan-status")).toContainText(/already arrived/i);
  });

  test("accepts a full personalised URL, as a phone camera would hand it over", async ({
    page,
  }) => {
    await page.goto(`/checkin/${paid.checkinCode}`);

    await page
      .getByTestId("guest-code-input")
      .fill(`https://example.test/i/${paid.slug}?to=${paid.guestCodes[0]}`);
    await page.getByRole("button", { name: "Check in" }).click();

    await expect(page.getByTestId("scan-result")).toContainText("Budi Santoso");
  });

  test("refuses a code from another event without confirming it exists", async ({
    page,
  }) => {
    await page.goto(`/checkin/${paid.checkinCode}`);

    await page.getByTestId("guest-code-input").fill("notarealguestcode");
    await page.getByRole("button", { name: "Check in" }).click();

    await expect(page.getByTestId("scan-result")).toContainText(
      /not on this guest list/i,
    );
  });

  test("rejects a revoked or invented check-in link", async ({ page }) => {
    await page.goto("/checkin/thiscodeisnotreal");

    await expect(page.getByText(/not valid/i)).toBeVisible();
    // No event name, no totals — a wrong link must disclose nothing.
    await expect(page.getByTestId("guest-code-input")).toHaveCount(0);
  });
});
