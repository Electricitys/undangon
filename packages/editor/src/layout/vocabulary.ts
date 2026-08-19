/**
 * The layout mode — how a design behaves on a screen wider than a phone — and
 * the storage format for its options.
 *
 * ## The two modes
 *
 * - **`responsive`** (the default, and the absence of everything here): the
 *   design is a website. It stretches, and the designer controls what happens at
 *   each breakpoint with the tablet and laptop viewports.
 * - **`frame`**: the design is a phone screen, held in a centred column with a
 *   decorative backdrop filling the rest of the window. This is the shape most
 *   Indonesian invitation vendors ship, and it lets a designer author *only* the
 *   mobile design and still have a defensible desktop page.
 *
 * ## Why this is wrapper state rather than a project key
 *
 * The same reason the loading screen's config is an attribute (`loader/
 * vocabulary.ts`) and animation's is (ADR 0015): the project's top level is
 * **closed**. `TemplateDataSchema`, `BlockFragmentSchema` and the zod save
 * schemas in `apps/api` all reject or silently strip unknown keys, so a new
 * top-level key would vanish on save, returning 200.
 *
 * There is a second reason here, and it is the decisive one.
 * `endpoints/invitation-from-template.ts` starts an invitation by copying
 * `template.data` and **nothing else** — not `meta`, not any other column. A
 * layout mode kept beside the project rather than inside it would be lost the
 * moment a customer used the template, which is the only moment that matters.
 * On the wrapper it copies for free.
 *
 * It also lands in exactly the right place at render: `ComponentWrapper.toHTML`
 * with `asDocument: false` emits the wrapper as an ordinary element, and
 * `render/render-project-data.ts` asks for `tag: "div"` — so these attributes
 * arrive on the outer `<div>` of the published page with no wiring at all, and
 * `collect.ts` can read the whole configuration back out of the markup. Nothing
 * scans the database.
 */

/** On the wrapper. Its value is what selects a mode; absent means responsive. */
export const LAYOUT_ATTR = "data-srg-layout";

export const LAYOUT_MODES = ["responsive", "frame"] as const;
export type LayoutMode = (typeof LAYOUT_MODES)[number];

/** `w:430,radius:24,shadow:1,blur:24,dim:35` — only non-defaults are written. */
export const FRAME_OPTS_ATTR = "data-srg-frame";

/**
 * The backdrop colour and image get their own attributes rather than a slot in
 * the compact encoding, because both can legally contain `:` and `,` and
 * escaping them into one string buys nothing but a parser to get wrong.
 */
export const FRAME_COLOR_ATTR = "data-srg-frame-color";
export const FRAME_IMAGE_ATTR = "data-srg-frame-image";

/**
 * Below this the frame is **inert** and a framed page is byte-identical to a
 * responsive one: no column, no backdrop, no nested scroll port. A phone is
 * already the shape the design was authored for, and introducing a scroll
 * container there would change `dvh` behaviour on exactly the device this
 * product is actually opened on.
 *
 * Deliberately the same 768px as the `tablet` viewport in
 * `components/Editor/constants/devices.ts`. If those two drift, a designer sees
 * the frame appear at one width on the canvas and another in the browser.
 */
export const FRAME_BREAKPOINT_PX = 768;

export type FrameOpts = {
  /** The column's width, px. Roughly a large phone. */
  w: number;
  /** Corner radius, px. */
  radius: number;
  /** Drop shadow under the column: 1 or 0. */
  shadow: number;
  /** Backdrop blur radius, px. Only meaningful with an image. */
  blur: number;
  /** Backdrop dim, percent black over the image. Only meaningful with an image. */
  dim: number;
};

export const FRAME_DEFAULTS: FrameOpts = {
  w: 430,
  radius: 0,
  shadow: 1,
  blur: 0,
  dim: 0,
};

/** Bounds, applied wherever a number enters — a control, the decoder, or a hand-edited attribute. */
export const FRAME_BOUNDS: Record<keyof FrameOpts, [number, number]> = {
  w: [320, 720],
  radius: [0, 48],
  shadow: [0, 1],
  blur: [0, 40],
  dim: [0, 90],
};

export const DEFAULT_BACKDROP_COLOR = "#111114";

const clampTo = (key: keyof FrameOpts, value: unknown): number => {
  const [min, max] = FRAME_BOUNDS[key];
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return FRAME_DEFAULTS[key];
  return Math.min(max, Math.max(min, parsed));
};

export const clampFrameOpts = (opts: Partial<FrameOpts>): FrameOpts => ({
  w: clampTo("w", opts.w ?? FRAME_DEFAULTS.w),
  radius: clampTo("radius", opts.radius ?? FRAME_DEFAULTS.radius),
  shadow: clampTo("shadow", opts.shadow ?? FRAME_DEFAULTS.shadow),
  blur: clampTo("blur", opts.blur ?? FRAME_DEFAULTS.blur),
  dim: clampTo("dim", opts.dim ?? FRAME_DEFAULTS.dim),
});

/**
 * `{ w: 430, radius: 24 }` → `"radius:24"`.
 *
 * Only non-defaults are written, so a design that took the defaults stores
 * nothing and the attribute stays absent — the same economy as
 * `encodeLoaderOpts`. An empty result means "all defaults".
 */
export const encodeFrameOpts = (opts: Partial<FrameOpts>): string => {
  const full = clampFrameOpts(opts);
  const parts: string[] = [];
  for (const key of ["w", "radius", "shadow", "blur", "dim"] as const) {
    if (full[key] !== FRAME_DEFAULTS[key]) parts.push(`${key}:${full[key]}`);
  }
  return parts.join(",");
};

/**
 * `"radius:24,blur:999"` → `{ w: 430, radius: 24, shadow: 1, blur: 40, dim: 0 }`.
 *
 * Never throws and never returns a partial, for the reason `decodeLoaderOpts`
 * gives: this runs on the published render path, where a mangled attribute has
 * to degrade to a working page rather than a 500.
 */
export const decodeFrameOpts = (
  encoded: string | null | undefined,
): FrameOpts => {
  const out: Partial<FrameOpts> = {};
  if (encoded) {
    for (const pair of encoded.split(",")) {
      const [key, value] = pair.split(":");
      const name = key?.trim() as keyof FrameOpts | undefined;
      if (!name || !(name in FRAME_DEFAULTS)) continue;
      // A truncated pair means *not specified*, not zero — `Number("")` is 0,
      // which is finite and in bounds, so without this a half-written attribute
      // would silently reconfigure the frame instead of falling back.
      const raw = value?.trim();
      if (!raw) continue;
      out[name] = Number(raw);
    }
  }
  return clampFrameOpts(out);
};

/**
 * A colour that is safe to interpolate into a generated stylesheet, or `null`.
 *
 * **This is a sanitiser, not a validator, and the distinction is the point.**
 * The value arrives from project data, which a designer — or a template
 * generator, or a marketplace block from a stranger — controls, and it is
 * concatenated into a `<style>` on a public page. `#fff; } body { display: none`
 * is a perfectly ordinary-looking string that would take the page down.
 *
 * So: an allowlist of the three shapes a colour control can produce, and
 * anything else falls back to the default. No escaping, no cleverness — a
 * rejected value is a wrong colour, which is visible and fixable; an accepted
 * one that escapes its declaration is not.
 */
export const safeColor = (value: string | null | undefined): string | null => {
  const raw = value?.trim();
  if (!raw) return null;
  if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw;
  if (/^(rgb|hsl)a?\(\s*[0-9a-z.,%/\s-]+\)$/i.test(raw)) return raw;
  if (/^[a-z]{3,20}$/i.test(raw)) return raw; // a named colour
  return null;
};

/**
 * A URL that is safe to put inside `url("…")`, or `null`.
 *
 * Same threat as `safeColor`, one step nastier: `url()` is a place where a
 * stray quote or paren ends the function early. Rather than escape, this
 * refuses anything containing a character that could — and restricts the scheme
 * to a same-origin path or `https:`, so a `javascript:` or `data:` value cannot
 * reach the page through a background image either.
 */
export const safeUrl = (value: string | null | undefined): string | null => {
  const raw = value?.trim();
  if (!raw) return null;
  if (/["'()\;\s]/.test(raw)) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (/^https:\/\/[^/]+\//i.test(raw)) return raw;
  return null;
};
