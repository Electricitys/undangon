import "server-only";
import { compile } from "@tailwindcss/node";

/**
 * Tailwind for a published invitation, compiled on the server from the classes
 * the design actually uses.
 *
 * ## The bug this exists to fix
 *
 * The editor canvas loads the Tailwind **browser JIT** (`canvas.scripts` in
 * `DEFAULT_EDITOR_OPTIONS`), so any utility class a designer types is compiled
 * live and renders correctly on the canvas. The published page had no such
 * thing: `HEADLESS_RENDER_OPTIONS` drops `canvas`, and `renderPublicProject`
 * emits only `<style>${getCss()}</style>${html}`. The single source of Tailwind
 * on that page was whatever Next compiled at build time by **scanning source
 * files**.
 *
 * The four runtime blocks survived only because their classes are hard-coded in
 * `apps/web` source, where `@source` sees them. A class a designer typed — or a
 * generator produced — lives in the database, and **nothing scans the
 * database**. So the page looked right on the canvas and published as unstyled
 * HTML: the worst failure mode there is, because it appears only after the
 * customer hits publish.
 *
 * `apps/web/app/globals.css` still carries `@source inline("size-full")`, which
 * is somebody having hit exactly this and patched one class by hand.
 *
 * ## Why compile server-side rather than ship the browser JIT
 *
 * Injecting `@tailwindcss/browser` into the published page would reach parity in
 * ten lines, and was rejected: it puts a CSS compiler and a CDN request in front
 * of the product's core artefact — a wedding invitation opened on a phone, on
 * mobile data — and guarantees a flash of unstyled content on every visit. A
 * cover block is `fixed inset-0`, so that flash is the whole screen.
 *
 * Compiling here costs ~27 ms once per server process and ~0 ms per render after
 * the builder warms, and emits only the classes the page uses (roughly 1 KB for a
 * typical section). It also pins the exact Tailwind version the app builds with,
 * so canvas, preview and production cannot drift apart.
 */

/**
 * Utilities only — deliberately not `@import "tailwindcss"`.
 *
 * The page already carries the app's own compiled stylesheet (theme layer,
 * preflight, and the `@property` registrations), so re-emitting those would be
 * five times the bytes to say the same thing twice. `@reference` loads the theme
 * so utilities resolve without emitting it, and the generated rules inline their
 * own fallbacks — `calc(var(--spacing, 0.25rem) * 4)` — so this stylesheet stands
 * up even on its own.
 */
const ENTRY =
  '@reference "tailwindcss"; @import "tailwindcss/utilities.css" layer(utilities);';

/** Matches the value of every `class` attribute in the rendered markup. */
const CLASS_ATTR_RE = /class="([^"]*)"/g;

type Build = (candidates: string[]) => string;

/**
 * Memoized for the life of the process. `compile()` loads and resolves the whole
 * design system; `build()` is the cheap part and carries its own cache, so the
 * second render of the same design costs nothing.
 */
let builder: Promise<Build> | null = null;

const getBuilder = (): Promise<Build> =>
  (builder ??= compile(ENTRY, {
    // Next runs with the app directory as cwd, which is where `tailwindcss`
    // resolves from. Resolution failures surface as a rejected promise and are
    // handled by the caller — a published page must never 500 over styling.
    base: process.cwd(),
    onDependency: () => {},
  }).then((result) => result.build));

/**
 * Every distinct class token in the markup.
 *
 * Deliberately naive: Tailwind's own `build()` silently ignores candidates that
 * are not utilities, so passing it `srg-gift-account` alongside `flex` costs a
 * lookup and produces nothing. Filtering here would mean re-implementing
 * Tailwind's parser to save that lookup.
 */
const extractCandidates = (html: string): string[] => {
  const found = new Set<string>();
  for (const match of html.matchAll(CLASS_ATTR_RE)) {
    for (const token of match[1]!.split(/\s+/)) {
      if (token) found.add(token);
    }
  }
  return [...found];
};

/**
 * The utility CSS for `html`, or `""` if it needs none.
 *
 * **Never throws.** This runs on the public render path, where a styling failure
 * must degrade to a plainer page rather than a 500 — the same rule the rest of
 * that path follows. A compile error is logged once and the page ships with the
 * project's own stylesheet only.
 */
export const compileTailwindFor = async (html: string): Promise<string> => {
  const candidates = extractCandidates(html);
  if (!candidates.length) return "";

  try {
    const build = await getBuilder();
    return build(candidates);
  } catch (error) {
    // Reset so a transient failure (a cold FS, a bad resolve) can recover on the
    // next request instead of poisoning the process.
    builder = null;
    console.error("[tailwind-runtime] failed to compile utilities", error);
    return "";
  }
};
