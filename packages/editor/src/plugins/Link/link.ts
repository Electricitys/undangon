/**
 * What a link may point at, and what may live inside one.
 *
 * Pure — no DOM, no editor. `grapesjs-plugin.ts` owns the command and the type
 * extension; this owns the two rules that have to be right, and it is the half a
 * node test can reach.
 */

/**
 * An `href` that is safe to put on a public page, or `null`.
 *
 * ## Why this is a sanitiser rather than a validator
 *
 * A link's `href` can be **bound to a content field**, which means the value is
 * typed by a *customer* and then rendered into an anchor on a page every guest
 * opens. `javascript:alert(document.cookie)` in that field is stored XSS on our
 * own origin — the exact class of bug `docs/journey.md` records shipping once
 * before, and the reason the deploy checklist carries a gate for it.
 *
 * So the scheme is an **allowlist**, and a rejected value becomes no link at all
 * rather than a cleaned-up guess. A missing link is visible and fixable; a
 * cleaned one that still executes is not. Same instinct as `layout/vocabulary.ts`'s
 * `safeUrl`, which is deliberately *not* reused: it permits only a same-origin
 * path or `https:`, and a link legitimately wants `mailto:`, `tel:` and `#frag`.
 *
 * ## The control-character strip is not cosmetic
 *
 * Browsers ignore ASCII control characters and whitespace *inside* a scheme, so a
 * tab spliced into `javascript:` still runs. Testing the raw string would let it
 * through. The probe is stripped and lower-cased before any decision, and the
 * **original** is what gets returned — so a legitimate `https://x/a%20b` keeps
 * its encoding.
 */
export const safeHref = (value: unknown): string | null => {
  if (typeof value !== "string") return null;

  const raw = value.trim();
  if (!raw) return null;

  const probe = raw.replace(/[\u0000-\u0020]/g, "").toLowerCase();
  if (!probe) return null;

  /**
   * ⚠️ **Backslashes are slashes here, and testing for `/` alone is a bypass.**
   *
   * WHATWG URL treats `\` as `/` for every special scheme, so a browser resolves
   * `/\evil.example` against an `https:` page as `https://evil.example/` —
   * verified against Node's URL parser, which is the same algorithm. The
   * protocol-relative check below tested `//` only, so `/\evil.example` slipped
   * through the `startsWith("/")` allowance, and `\\evil.example` slipped through
   * the *scheme-less* allowance at the bottom because it contains no colon.
   *
   * Two escapes for one rule, so the rule is normalised once here and every test
   * below reads the normalised form.
   */
  const slashed = probe.replace(/\\/g, "/");

  // Refused outright. `blob:` and `data:` can carry HTML with script in it, and
  // `file:` leaks the reader's own machine into the page.
  if (/^(javascript|data|vbscript|file|blob|about):/.test(probe)) return null;

  // Protocol-relative. Legal, and almost never what anyone typed on purpose — it
  // is a standard way to smuggle an off-site URL past a check that only looked
  // for `http`. Any leading pair of slashes, in either spelling.
  if (slashed.startsWith("//")) return null;

  // A fragment or a root-relative path. Nothing to smuggle in either, now that a
  // single leading backslash cannot masquerade as one.
  if (raw.startsWith("#")) return raw;
  if (slashed.startsWith("/")) return raw;

  if (/^(https?:|mailto:|tel:)/.test(probe)) return raw;

  /**
   * No scheme at all — a relative path like `rsvp` or `../gallery`, which cannot
   * execute anything.
   *
   * A bare domain (`example.com`) also lands here and resolves *relative*, which
   * is not what the person meant. Left alone deliberately: prefixing `https://`
   * would be guessing, and a link that visibly goes nowhere is easier to diagnose
   * than one that silently went somewhere else.
   *
   * ⚠️ **Only a colon before the first `/`, `?` or `#` is a scheme.** Testing
   * `includes(":")` refused `rsvp?time=10:00` — a perfectly ordinary relative URL
   * — and refusing means *dropping the attribute*, so the link silently
   * disappeared rather than visibly failing. A backslash counts as a delimiter
   * too, for the reason above.
   */
  const scheme = /^[^/\\?#]*:/.exec(slashed);
  if (!scheme) return raw;

  return null;
};

/**
 * Tags that may not appear inside an `<a>`.
 *
 * The HTML spec forbids *interactive content* as a descendant of a link. It is
 * not a style rule: nested interactive elements have no defined click target,
 * take two tab stops, and are announced wrong by screen readers. Browsers parse
 * it without complaint, which is exactly why it ships.
 *
 * `label` is here because it delegates its own click to a control, and `summary`
 * because it toggles its `details`.
 */
export const INTERACTIVE_TAGS: ReadonlySet<string> = new Set([
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "iframe",
  "embed",
  "object",
  "details",
  "summary",
  "audio",
  "video",
]);

export const isInteractiveTag = (tagName: unknown): boolean =>
  typeof tagName === "string" && INTERACTIVE_TAGS.has(tagName.toLowerCase());

/**
 * Tags that should **become** an `<a>` rather than be wrapped in one.
 *
 * ## ⚠️ This is a different question from {@link INTERACTIVE_TAGS}, and conflating
 * them destroyed elements
 *
 * That set answers *"may this live inside a link?"*. This one answers *"is this
 * thing essentially a control whose whole job is to be clicked?"* — and only for
 * those is rebuilding it as an anchor an improvement rather than a demolition.
 *
 * `core:wrap-in-link` used the first set for both, so *Turn into link* on a
 * `video`, `iframe`, `embed`, `object`, `details` or `select` rebuilt it as
 * `{type:"link", tagName:"a"}`: the element's semantics and its playback or embed
 * behaviour gone, its `src`/`poster`/`controls` left behind as meaningless
 * attributes on an anchor — while the menu cheerfully said *Turn into link*.
 *
 * Block internals were protected by accident, because `LOCK_PROPS` sets
 * `draggable: false` and `canWrapInLink` refuses a restricted `draggable`. The
 * exposure was anything **outside** a locked block: pasted markup, and
 * `plugins/VideoEmbed`, whose model `tagName` is `video` or `iframe`.
 *
 * Anything interactive but *not* here is simply refused by `canWrapInLink` — the
 * honest answer, since neither wrapping nor converting it is valid.
 */
export const CONVERTS_TO_LINK: ReadonlySet<string> = new Set([
  "a",
  "button",
  "input",
  // Delegates its own click to a control, so an anchor is a fair substitute for
  // the one thing it was doing.
  "label",
]);

export const convertsToLink = (tagName: unknown): boolean =>
  typeof tagName === "string" && CONVERTS_TO_LINK.has(tagName.toLowerCase());

/**
 * The wrapper a *Wrap in link* produces.
 *
 * A **function**, for the reason `plugins/Box/box.ts` gives: GrapesJS mutates a
 * definition object it is handed, so a shared constant would be modified by the
 * first component built from it.
 */
export const linkDefinition = (
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  type: "link",
  name: "Link",
  ...extra,
});
