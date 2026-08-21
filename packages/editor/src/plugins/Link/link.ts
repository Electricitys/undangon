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

  // Refused outright. `blob:` and `data:` can carry HTML with script in it, and
  // `file:` leaks the reader's own machine into the page.
  if (/^(javascript|data|vbscript|file|blob|about):/.test(probe)) return null;

  // Protocol-relative. Legal, and almost never what anyone typed on purpose — it
  // is a standard way to smuggle an off-site URL past a check that only looked
  // for `http`.
  if (probe.startsWith("//")) return null;

  // A fragment or a root-relative path. Nothing to smuggle in either.
  if (raw.startsWith("#") || raw.startsWith("/")) return raw;

  if (/^(https?:|mailto:|tel:)/.test(probe)) return raw;

  /**
   * No scheme at all — a relative path like `rsvp` or `../gallery`, which cannot
   * execute anything.
   *
   * A bare domain (`example.com`) also lands here and resolves *relative*, which
   * is not what the person meant. Left alone deliberately: prefixing `https://`
   * would be guessing, and a link that visibly goes nowhere is easier to diagnose
   * than one that silently went somewhere else.
   */
  if (!probe.includes(":")) return raw;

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
