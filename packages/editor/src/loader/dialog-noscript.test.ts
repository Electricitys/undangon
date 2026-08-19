import { describe, expect, it } from "vitest";
import { collectDialogNoScript } from "./dialog-noscript";
import { DIALOG_CLASS, LOADER_ATTR } from "./vocabulary";

/**
 * `data-open` **first**, which is where GrapesJS actually puts it — ahead of even
 * `id`. Asserted against that order on purpose: the first version of this module
 * matched only when some other attribute came first, so every real page slipped
 * through while a hand-written fixture passed.
 */
const coverTag = (open: boolean) =>
  `<div data-open="${open}" id="ihgg" class="${DIALOG_CLASS} fixed inset-0"><p>Kepada Yth.</p></div>`;

const loaderTag = () =>
  `<section ${LOADER_ATTR}="" class="${DIALOG_CLASS} srg-loader" data-open="true"></section>`;

describe("collectDialogNoScript", () => {
  /**
   * The reason the module exists. A cover that ships open — which it now does, so
   * that the invitation is never seen before the cover covers it — would otherwise
   * trap a guest whose JavaScript never runs behind a panel with a dead button.
   */
  it("reveals the page for a cover that ships open", () => {
    const out = collectDialogNoScript(coverTag(true));

    expect(out).not.toBeNull();
    expect(out).toContain("<noscript>");
    expect(out).toContain("display:none !important");
    expect(out).toContain(`.${DIALOG_CLASS}:not([${LOADER_ATTR}])`);
  });

  /** A cover the designer chose to ship closed needs no rescuing. */
  it("emits nothing for a cover that ships closed", () => {
    expect(collectDialogNoScript(coverTag(false))).toBeNull();
  });

  /** The common case: the vast majority of pages have no overlay at all. */
  it("emits nothing for a page with no dialog", () => {
    expect(collectDialogNoScript("<section><h1>John &amp; Jane</h1></section>")).toBeNull();
  });

  /**
   * The loading screen carries `.srg-dialog` and `data-open="true"` too, but it
   * already owns a CSS-only reveal on a timer in `loader-css.ts`. Two mechanisms
   * racing to dismiss one overlay is worse than either alone.
   */
  it("ignores a loading screen, which has its own failsafe", () => {
    expect(collectDialogNoScript(loaderTag())).toBeNull();
  });

  /** And still rescues the cover on a page carrying both. */
  it("still fires for a cover sharing a page with a loading screen", () => {
    expect(collectDialogNoScript(loaderTag() + coverTag(true))).not.toBeNull();
  });

  /**
   * Whole-tag matching, so GrapesJS is free to serialize attributes in whatever
   * order it likes — including putting the marker after `data-open`.
   */
  it("does not care what order the attributes are serialized in", () => {
    const loaderFirst = `<section data-open="true" ${LOADER_ATTR}="" class="${DIALOG_CLASS}"></section>`;
    const loaderLast = `<section class="${DIALOG_CLASS}" data-open="true" ${LOADER_ATTR}=""></section>`;
    expect(collectDialogNoScript(loaderFirst)).toBeNull();
    expect(collectDialogNoScript(loaderLast)).toBeNull();

    const coverLast = `<div id="ihgg" class="${DIALOG_CLASS}" data-open="true"></div>`;
    expect(collectDialogNoScript(coverLast)).not.toBeNull();
  });

  /** `\b`, not a leading `\s`, so this must not read as an open dialog. */
  it("is not fooled by an attribute merely ending in data-open", () => {
    expect(collectDialogNoScript('<div xdata-open="true"></div>')).toBeNull();
  });
});
