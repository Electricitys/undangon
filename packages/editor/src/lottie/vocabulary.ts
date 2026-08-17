import { DIALOG_CLASS, DIALOG_OPEN_ATTR } from "../loader/vocabulary";

/**
 * The Lottie block's storage format and its bounds.
 *
 * ## Why the config is attributes
 *
 * The same reason animation's and the loading screen's are (ADR 0015): `data` is
 * closed at the top level — `TemplateDataSchema`, `BlockFragmentSchema` and
 * `PROJECT_KEYS` all set `additionalProperties: false`, and the zod save schemas
 * strip unknown keys *silently*, returning 200.
 *
 * There is a second reason here. The runtime is a **page-level** script collected
 * from the rendered markup, not a per-component `script`, so it only ever sees
 * serialized HTML — it has no model to read props off. That choice is deliberate:
 * GrapesJS emits component scripts once per type at the *end* of the document,
 * and every instance would then independently need the shared player. One manager
 * that fetches the player once and owns every instance is strictly cheaper on
 * exactly the connection this product is opened over.
 */

/** Marks the block. Its presence in the markup is what triggers the feature. */
export const LOTTIE_ATTR = "data-srg-lottie";

/** The normalised animation JSON's URL — a `media` row, always `application/json`. */
export const LOTTIE_SRC_ATTR = "data-srg-lottie-src";

/** `sp:150,tr:load` — only non-defaults are written. */
export const LOTTIE_OPTS_ATTR = "data-srg-lottie-opts";

/** The empty child the player renders into. */
export const LOTTIE_MOUNT_ATTR = "data-srg-lottie-mount";

/**
 * The still frame. This is the element that makes the block safe: it is ordinary
 * markup, so a page whose script never runs shows the artwork rather than a hole.
 * See `lottie-css.ts`.
 */
export const LOTTIE_POSTER_ATTR = "data-srg-lottie-poster";

/**
 * Runtime-only, never in the model. `"ready"` is what fades the poster out, so
 * the poster is only ever hidden by something that has already drawn a first
 * frame over it.
 */
export const LOTTIE_STATE_ATTR = "data-srg-lottie-state";

/**
 * The block's aspect ratio, written as a **GrapesJS component style** when an
 * asset is picked — so it lands in the project's own CSS and reserves the box
 * with no JavaScript and no poster. Emitting it from `lottie-css.ts` instead
 * would have made one shared rule beat a designer's Style Manager sizing.
 */
export const LOTTIE_RATIO_VAR = "--srg-lottie-ar";

/**
 * The cover contract, re-exported rather than re-declared.
 *
 * `.srg-dialog[data-open="true"]` is what the cover block, the loading screen and
 * the animation runtime already agree on: while one is open, nothing behind it
 * should be playing. A Lottie needs the same gate for the same reason animation
 * rule C1 exists — a `fixed inset-0` overlay leaves an IntersectionObserver
 * reporting the whole page as visible beneath it, so a `view`-triggered animation
 * would burn its entire run unseen behind a splash.
 *
 * **Do not add a third copy of these strings.** Renaming `.srg-dialog` already
 * breaks three features together.
 */
export { DIALOG_CLASS, DIALOG_OPEN_ATTR };

/**
 * How many instances may play at once.
 *
 * Every playing Lottie is SVG being rewritten each frame on the main thread. A
 * long invitation with a decorative animation per section would otherwise have
 * ten of them running, most of them off-screen, on a mid-range Android holding a
 * wedding link from WhatsApp. Off-screen instances are paused first; this is the
 * ceiling for the ones that remain.
 */
export const LOTTIE_MAX_PLAYING = 3;

export type LottieTrigger = "view" | "load";
export type LottieFit = "contain" | "cover";

export type LottieOpts = {
  loop: boolean;
  /** Playback rate as a percentage. 100 is the file's own timing. */
  speed: number;
  reverse: boolean;
  /**
   * `view` plays when the block scrolls into view; `load` plays as soon as the
   * page is ready. `view` is the default because an animation that finished
   * before the guest scrolled to it was never seen — and because playing every
   * animation on a long page at once is the worst thing for battery.
   *
   * Both are still held behind an open `.srg-dialog`.
   */
  trigger: LottieTrigger;
  fit: LottieFit;
};

export const LOTTIE_DEFAULTS: LottieOpts = {
  loop: true,
  speed: 100,
  reverse: false,
  trigger: "view",
  fit: "contain",
};

export const LOTTIE_SPEED_BOUNDS: [number, number] = [25, 400];

/**
 * Short keys, because a repeat clones every attribute onto every row.
 *
 * Exported because the serialized runtime cannot import: it is handed this table
 * in its config and decodes against it, so there is no second copy of the
 * encoding to drift — the same arrangement animation uses for its easing curves.
 */
export const LOTTIE_OPT_KEYS = {
  loop: "lp",
  speed: "sp",
  reverse: "rv",
  trigger: "tr",
  fit: "ft",
} as const;

const KEYS = LOTTIE_OPT_KEYS;

/**
 * The exact substring a `cover` block's options attribute contains.
 *
 * `lottie-css.ts` selects on it (`[data-srg-lottie-opts*="ft:cover"]`) so the
 * poster's `object-fit` matches the player's `preserveAspectRatio` **with no
 * JavaScript** — the two must agree, or the still and the animation are framed
 * differently and the handover visibly jumps.
 *
 * Derived from `KEYS` rather than written out, so renaming a key cannot leave
 * the stylesheet silently selecting nothing.
 */
export const LOTTIE_FIT_COVER_TOKEN = `${KEYS.fit}:cover`;

const clampSpeed = (value: unknown): number => {
  const [min, max] = LOTTIE_SPEED_BOUNDS;
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return LOTTIE_DEFAULTS.speed;
  return Math.min(max, Math.max(min, parsed));
};

export const clampLottieOpts = (opts: Partial<LottieOpts>): LottieOpts => ({
  loop: opts.loop ?? LOTTIE_DEFAULTS.loop,
  speed: clampSpeed(opts.speed ?? LOTTIE_DEFAULTS.speed),
  reverse: opts.reverse ?? LOTTIE_DEFAULTS.reverse,
  trigger: opts.trigger === "load" ? "load" : LOTTIE_DEFAULTS.trigger,
  fit: opts.fit === "cover" ? "cover" : LOTTIE_DEFAULTS.fit,
});

/**
 * `{ speed: 150 }` → `"sp:150"`.
 *
 * Only non-defaults are written, the same economy as `encodeOpts` and
 * `encodeLoaderOpts`: a block left on its defaults carries no options attribute
 * at all. An empty result means "all defaults".
 */
export const encodeLottieOpts = (opts: Partial<LottieOpts>): string => {
  const full = clampLottieOpts(opts);
  const parts: string[] = [];
  if (full.loop !== LOTTIE_DEFAULTS.loop) parts.push(`${KEYS.loop}:${full.loop ? 1 : 0}`);
  if (full.speed !== LOTTIE_DEFAULTS.speed) parts.push(`${KEYS.speed}:${full.speed}`);
  if (full.reverse !== LOTTIE_DEFAULTS.reverse) {
    parts.push(`${KEYS.reverse}:${full.reverse ? 1 : 0}`);
  }
  if (full.trigger !== LOTTIE_DEFAULTS.trigger) parts.push(`${KEYS.trigger}:${full.trigger}`);
  if (full.fit !== LOTTIE_DEFAULTS.fit) parts.push(`${KEYS.fit}:${full.fit}`);
  return parts.join(",");
};

/**
 * `"sp:150,tr:load"` → a full `LottieOpts`.
 *
 * Never throws and never returns a partial: an unparseable, truncated or
 * hand-mangled attribute yields defaults for whatever it failed to express. This
 * runs on the published render path, where a malformed attribute must degrade to
 * a working page rather than a 500.
 */
export const decodeLottieOpts = (encoded: string | null | undefined): LottieOpts => {
  const out: Partial<LottieOpts> = {};
  if (encoded) {
    for (const pair of encoded.split(",")) {
      const [rawKey, rawValue] = pair.split(":");
      const key = rawKey?.trim();
      const value = rawValue?.trim();
      // A truncated pair means *not specified*, not zero — mirrors the loader's
      // decoder, where `Number("")` being `0` silently reconfigured the overlay.
      if (!key || !value) continue;

      if (key === KEYS.loop) out.loop = value !== "0";
      else if (key === KEYS.speed) out.speed = Number(value);
      else if (key === KEYS.reverse) out.reverse = value !== "0";
      else if (key === KEYS.trigger) out.trigger = value === "load" ? "load" : "view";
      else if (key === KEYS.fit) out.fit = value === "cover" ? "cover" : "contain";
    }
  }
  return clampLottieOpts(out);
};
