import { expect, test } from "@playwright/test";
import { asFreshClient, fixtures } from "./fixtures";

/**
 * The anonymous onboarding funnel — catalog to created invitation.
 *
 * The bait's whole promise is that nothing typed before registration is lost:
 * a visitor fills the designer's form with no account, registers at the moment
 * of commitment, and lands in the panel with their answers already stored. So
 * the journey test asserts the *values*, not just the navigation.
 *
 * The fixture template (see `global-setup.ts`) declares two sections — Couple
 * (two half-width text fields, described) and Event (a date and an image
 * field) — so the wizard's steps, the section description, and the image
 * deferral are all exercised by one design.
 */
const funnel = fixtures().startFunnel;

test.describe("Start funnel — anonymous", () => {
  test.use(asFreshClient("start-funnel-journey"));

  test("marketplace CTA leads to the onboarding form, not login", async ({
    page,
  }) => {
    await page.goto(`/marketplace/${funnel.slug}`);

    const cta = page.getByRole("link", { name: /create your invitation/i });
    await expect(cta).toBeVisible();
    await expect(
      page.getByText(/fill in your details first/i),
    ).toBeVisible();

    await cta.click();
    await page.waitForURL(`**/start/${funnel.slug}`);

    // Step one is the designer's first section, description included.
    await expect(
      page.getByRole("heading", { name: "Couple", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Who is getting married")).toBeVisible();
    // The sample values pre-fill the form — the bait starts out complete.
    await expect(page.getByLabel(/bride's name/i)).toHaveValue("Ayu");
  });

  test("full journey: fill → register → invitation created with the answers", async ({
    page,
  }) => {
    await page.goto(`/start/${funnel.slug}`);

    // Step 1 — Couple. Overwrite a sample value so the assertion at the end
    // proves the *visitor's* answer survived, not the designer's default.
    await page.getByLabel(/bride's name/i).fill("Sari");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 2 — Event: the date field, and the image field replaced by the
    // deferred-photos notice (no session, no asset library).
    await expect(page.getByLabel(/event date/i)).toBeVisible();
    await expect(page.getByText(/right after creating your account/i)).toBeVisible();
    await expect(page.getByLabel(/couple photo/i)).toHaveCount(0);

    // The moment of commitment: create → register, with the return path in ?to=.
    await page.getByRole("button", { name: /create my invitation/i }).click();
    await page.waitForURL(/\/register\?to=/);

    const username = `e2e-funnel-${Date.now()}`;
    await page.locator("#email").fill(`${username}@example.com`);
    await page.locator("#username").fill(username);
    await page.locator("#password").fill("changeme");
    await page.locator("#confirm_password").fill("changeme");
    await page.getByRole("button", { name: /create account/i }).click();

    // Back on /start with ?resume=1, which auto-creates and lands in the panel.
    await page.waitForURL(/\/invitations\/edit\/\d+/, { timeout: 30_000 });

    // The Content tab is the default tab, showing the value typed before the
    // account existed. By `name` attribute — react-hook-form stamps it.
    await expect(page.locator('input[name="brideName"]')).toHaveValue("Sari");

    // The parked draft is cleared once it has become a real invitation.
    const draft = await page.evaluate(
      (id) => window.localStorage.getItem(`undangon:start-draft:${id}`),
      funnel.templateId,
    );
    expect(draft).toBeNull();
  });
});

test.describe("Start funnel — draft survival", () => {
  test.use(asFreshClient("start-funnel-draft"));

  test("typed values survive navigating away and back", async ({ page }) => {
    await page.goto(`/start/${funnel.slug}`);

    await page.getByLabel(/bride's name/i).fill("Dewi");
    // The draft write is debounced at 500ms.
    await page.waitForTimeout(700);

    await page.goto(`/marketplace/${funnel.slug}`);
    await page.goto(`/start/${funnel.slug}`);

    await expect(page.getByLabel(/bride's name/i)).toHaveValue("Dewi");
  });
});

test.describe("Start funnel — signed in", () => {
  // The suite's default storage state is the paid fixture — already signed in.

  test("creates immediately, with no register step", async ({ page }) => {
    await page.goto(`/start/${funnel.slug}`);

    await page.getByLabel(/bride's name/i).fill("Intan");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: /create my invitation/i }).click();

    await page.waitForURL(/\/invitations\/edit\/\d+/, { timeout: 30_000 });
    await expect(page.locator('input[name="brideName"]')).toHaveValue("Intan");
  });
});
