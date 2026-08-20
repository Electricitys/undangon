import { expect, test } from "@playwright/test";
import { fixtures } from "./fixtures";

/**
 * The canvas half of the video fix — the half no other suite can reach.
 *
 * `video-embed.test.ts` runs headless, so it never constructs a view, and the
 * published-page specs only ever see `toHTML` output. What broke a designer's
 * Tailwind selectors lived exactly in between: GrapesJS's `ComponentVideoView`
 * pins its `tagName` to `'div'` and appends the real media element *inside* it,
 * while the model's `tagName` — the only thing a published page goes through — is
 * `iframe` or `video`. One component, two shapes:
 *
 * ```html
 * canvas    <div class="w-full aspect-video"><iframe class="gjs-no-pointer" …></iframe></div>
 * published <iframe class="w-full aspect-video" src="…"></iframe>
 * ```
 *
 * So this asserts the canvas DOM directly, inside `iframe.gjs-frame`. The
 * `assembled` fixture already carries both providers — an embedded YouTube video
 * and a self-hosted one — and belongs to the signed-in user, so nothing has to be
 * dragged out of the block panel to get there.
 */
test.describe("The video block on the canvas", () => {
  const assembled = fixtures().assembled;

  /** The canvas is an iframe, and GrapesJS mounts the document inside it. */
  const canvas = (page: import("@playwright/test").Page) =>
    page.frameLocator("iframe.gjs-frame");

  const openEditor = async (page: import("@playwright/test").Page) => {
    await page.goto(`/invitations/editor/${assembled.slug}`);
    // The project load, not just the frame: the video nodes are what is being
    // asserted, so wait for one of them rather than a fixed timeout.
    await expect(
      canvas(page).locator('[data-gjs-type="video"]').first(),
    ).toBeAttached({ timeout: 60_000 });
  };

  test("renders the media element itself, not a wrapper div", async ({ page }) => {
    await openEditor(page);

    // Every video on the canvas *is* a media element. Core's wrapper would make
    // these divs, with the real element as an untyped child.
    const tags = await canvas(page)
      .locator('[data-gjs-type="video"]')
      .evaluateAll((els) => els.map((el) => el.tagName.toLowerCase()));

    expect(tags.length).toBeGreaterThanOrEqual(2);
    expect(tags).toContain("iframe");
    expect(tags).toContain("video");
    expect(tags).not.toContain("div");
  });

  test("puts the designer's classes on that same element", async ({ page }) => {
    await openEditor(page);

    // The whole point: a selector written against the canvas has to keep matching
    // once published. `aspect-video` is on the block definition, so it is the
    // class that used to land on the wrapper here and on the element there.
    await expect(
      canvas(page).locator('iframe[data-gjs-type="video"].aspect-video'),
    ).toBeAttached();
    await expect(
      canvas(page).locator('video[data-gjs-type="video"].aspect-video'),
    ).toBeAttached();
  });

  test("has no media element nested inside another", async ({ page }) => {
    await openEditor(page);

    // The precise shape of the old bug, stated as its own assertion: core put the
    // iframe *inside* the typed wrapper. Nothing should nest now.
    await expect(
      canvas(page).locator('[data-gjs-type="video"] iframe, [data-gjs-type="video"] video'),
    ).toHaveCount(0);
  });

  /**
   * The editor half of the `attributes.src` repair. The fixture stores this node
   * broken on purpose — mp4 on the prop, stale embed URL on the attribute — and
   * `normalizeProjectData` runs `normalizeVideoSrc` before `grapesjs.init`,
   * which is the only moment it can work.
   */
  test("shows a self-hosted video's own file, not a stale embed URL", async ({
    page,
  }) => {
    await openEditor(page);

    const src = await canvas(page)
      .locator('video[data-gjs-type="video"]')
      .first()
      .getAttribute("src");

    expect(src).toContain("/media/e2e-clip.mp4");
    expect(src).not.toContain("youtube");
  });

  /**
   * The cost of dropping the wrapper, pinned so it stays a deliberate trade-off
   * rather than a surprise. A cross-origin iframe swallows the clicks the wrapper
   * used to catch, so embeds opt out of hit testing and are selected from the
   * Layer Manager instead; a self-hosted `<video>` is a normal element in this
   * document and stays clickable. See `video-canvas-css.ts` and `RISKS.md`.
   */
  test("keeps a self-hosted video clickable and lets embeds fall through", async ({
    page,
  }) => {
    await openEditor(page);

    const pointerEvents = await canvas(page)
      .locator('[data-gjs-type="video"]')
      .evaluateAll((els) =>
        els.map((el) => [
          el.tagName.toLowerCase(),
          getComputedStyle(el).pointerEvents,
        ]),
      );

    expect(pointerEvents).toContainEqual(["iframe", "none"]);
    expect(pointerEvents).toContainEqual(["video", "auto"]);
  });

  /**
   * The one thing core never has to do, and the riskiest part of dropping the
   * wrapper.
   *
   * `ComponentVideo.updateTraits` flips the model's `tagName` between `video` and
   * `iframe` with `{ silent: true }` and the comment *"avoid break in view"* —
   * core can afford that because its wrapper is always a `div`. Ours *is* the
   * media element, so a provider switch has to rebuild it, and Backbone reads
   * `tagName` only once when it first builds the element.
   *
   * Driven through the real trait panel rather than a model call, because what has
   * to survive is the whole round trip: the select writes the prop, core rebuilds
   * the trait list, and the element is replaced underneath a *selected* component.
   */
  test("rebuilds the element when the provider changes its tag", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));

    await openEditor(page);

    const providerTrait = async () => {
      const trait = page
        .getByRole("region", { name: "Properties" })
        .getByRole("combobox")
        .first();
      await expect(trait).toBeVisible({ timeout: 20_000 });
      return trait;
    };

    const choose = async (option: string) => {
      await (await providerTrait()).click();
      await expect(page.getByRole("option").first()).toBeVisible();
      // Exact: "Youtube" is also a prefix of "Youtube (no cookie)".
      await page.getByRole("option", { name: option, exact: true }).click();
    };

    // Select the self-hosted one, which is clickable precisely because it is a
    // real `<video>` in this document and carries no wrapper.
    await canvas(page).locator('video[data-gjs-type="video"]').first().click({
      force: true,
    });
    await page.getByRole("button", { name: "Properties" }).click();

    // `video` → `iframe`: the tag changes, so the element is replaced. Scoped to
    // the *selected* node — the fixture carries more than one self-hosted video,
    // and a global count would assert something about the others too.
    const selected = canvas(page).locator('[data-gjs-type="video"].gjs-selected');
    await choose("Youtube");
    await expect(selected).toHaveCount(1, { timeout: 20_000 });
    await expect(
      canvas(page).locator('video[data-gjs-type="video"].gjs-selected'),
    ).toHaveCount(0);
    // The replacement kept the designer's classes and the selection, and resolved
    // its own URL — none of which survive a naive `el.outerHTML` swap.
    await expect(selected).toHaveClass(/aspect-video/);
    expect(await selected.getAttribute("src")).toContain("youtube.com/embed");

    // `iframe` → `iframe`: same tag, so this must *not* rebuild — only the URL
    // moves. The no-cookie host is the observable difference.
    await choose("Youtube (no cookie)");
    await expect(selected).toHaveAttribute("src", /youtube-nocookie\.com/, {
      timeout: 20_000,
    });

    // And back to a `<video>`, which is the switch a designer actually makes.
    await choose("HTML5 Source");
    await expect(
      canvas(page).locator('video[data-gjs-type="video"].gjs-selected'),
    ).toHaveCount(1, { timeout: 20_000 });
    await expect(
      canvas(page).locator('iframe[data-gjs-type="video"].gjs-selected'),
    ).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  /**
   * The panel has to tell the truth about why a video plays.
   *
   * `MEDIA_MODE_PRESET.video` labels the default mode *"Video (muted loop)"* but
   * only applies when a designer **switches** the mode, so accepting the default
   * and ticking Autoplay by hand left `muted` off — the panel claimed a muted loop
   * while the browser refused to play an unmuted one. `__srgMuteForAutoplay`
   * couples the two props, and because it writes the *model* the checkbox moves
   * where the designer can see it, rather than the page quietly shipping something
   * the panel denies.
   */
  test("ticks Muted when the designer ticks Autoplay", async ({ page }) => {
    await openEditor(page);

    await canvas(page).locator('video[data-gjs-type="video"]').first().click({
      force: true,
    });
    await page.getByRole("button", { name: "Properties" }).click();

    // `switch`, not `checkbox` — `TraitPropertyField` renders a Radix Switch, so
    // `check()`/`uncheck()` do not apply and `toBeChecked` reads `aria-checked`.
    const properties = page.getByRole("region", { name: "Properties" });
    const autoplay = properties.getByRole("switch", { name: "Autoplay" });
    const muted = properties.getByRole("switch", { name: "Muted" });
    await expect(autoplay).toBeVisible({ timeout: 20_000 });
    await expect(muted).not.toBeChecked();

    await autoplay.click();
    await expect(muted).toBeChecked({ timeout: 10_000 });

    // The canvas element follows the model, so it is genuinely playable now.
    await expect(
      canvas(page).locator('video[data-gjs-type="video"]').first(),
    ).toHaveJSProperty("muted", true);

    // One direction only: the choice is the designer's again once the impossible
    // combination is gone.
    await autoplay.click();
    await expect(autoplay).not.toBeChecked();
    await expect(muted).toBeChecked();
  });
});
