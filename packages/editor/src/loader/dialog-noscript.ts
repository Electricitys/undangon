import { DIALOG_CLASS, DIALOG_OPEN_ATTR, LOADER_ATTR } from "./vocabulary";

/**
 * The no-JS escape hatch for a cover that ships **open**.
 *
 * ## Why it has to exist
 *
 * The cover block's markup used to ship `data-open="false"` and let its script
 * flip the attribute on load. That was a flash — GrapesJS emits component scripts
 * as one `<script>` after all the markup, so the guest saw the invitation and then
 * watched the cover fade in over it. `__srgSyncOpen` fixed that by putting the
 * state in the markup, which means a published cover now arrives already open.
 *
 * That trade has a sharp edge. The old markup was *accidentally* safe with
 * JavaScript blocked: the cover simply never appeared and the invitation was
 * readable. Shipping it open makes a JS-less guest stare at a full-screen panel
 * whose only button is dead, with no way in. ADR 0018 treats that class of
 * failure as non-negotiable — the loading screen carries a whole CSS-only
 * failsafe for it — so the cover gets the equivalent.
 *
 * ## Why `<noscript>` rather than a media query
 *
 * `@media (scripting: none)` says exactly the right thing but is too young to bet
 * a wedding invitation on: where it is unrecognised the rule is dropped and the
 * guest is trapped again, which is the wrong direction to fail in. `<noscript>` in
 * the body is parsed as ordinary markup whenever scripting is disabled and has
 * been since forever, so it needs no feature detection.
 *
 * ## Why the loading screen is excluded
 *
 * It carries `.srg-dialog` too, but it already owns a CSS-only reveal in
 * `loader-css.ts` that runs on a timer with no script at all. Revealing it here as
 * well would mean two mechanisms racing to dismiss the same overlay.
 */

/** `display` rather than `opacity`: the safe state is the cover not being there. */
const REVEAL_CSS =
  `.${DIALOG_CLASS}:not([${LOADER_ATTR}])[${DIALOG_OPEN_ATTR}="true"]` +
  `{display:none !important}`;

/**
 * Any tag carrying `data-open="true"`. Whole-tag matching, so attribute order
 * inside it does not matter — and GrapesJS does in fact serialize `data-open`
 * *first*, ahead of even `id`, which is what an earlier `\\s[^>]*\\s` here got
 * wrong: it demanded a second run of whitespace and so matched nothing at all.
 *
 * `\\b` rather than a leading `\\s` for the same reason, and it still refuses a
 * hypothetical `xdata-open` — two word characters have no boundary between them.
 */
const OPEN_TAG = /<[a-z][a-z0-9-]*\s[^>]*?\bdata-open="true"[^>]*>/gi;

/**
 * The `<noscript>` a rendered page needs, or `null` if it needs none — the same
 * shape and the same economy as `collectAnimationAssets` and `collectLoaderAssets`:
 * a page with no cover, or with only a loading screen, ships nothing at all.
 */
export const collectDialogNoScript = (html: string): string | null => {
  for (const match of html.matchAll(OPEN_TAG)) {
    if (!match[0]!.includes(LOADER_ATTR)) {
      return `<noscript><style>${REVEAL_CSS}</style></noscript>`;
    }
  }
  return null;
};
