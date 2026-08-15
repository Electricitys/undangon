/**
 * The animation stylesheet, built from the presets a page actually uses.
 *
 * ## Nothing is ever hidden by this stylesheet
 *
 * There is no `opacity: 0` rule anywhere in here, and that is the single most
 * important property of the file. A published page is injected with
 * `dangerouslySetInnerHTML`; if the runtime is blocked, fails, or simply never
 * executes, an unguarded `opacity: 0` would publish a **blank wedding
 * invitation** — the same category of failure `tailwind-runtime.ts` exists to
 * prevent, and it would only be discovered by the customer after they hit
 * publish.
 *
 * So the hidden state is not a declaration. An element waiting to enter is
 * *paused at frame 0 of its own entrance*:
 *
 *     [data-anim-in][data-anim-state="pending"] { animation-play-state: paused }
 *
 * With `animation-fill-mode: both`, a paused animation renders its `from` frame,
 * which for every entrance preset is the invisible one. Two things fall out of
 * that. First, `data-anim-state` is written only by the runtime, so no JavaScript
 * means no hidden elements — the page is merely static. Second, animated values
 * outrank normal declarations in the cascade, so a designer's `#id { opacity: 1 }`
 * from the Style Manager cannot accidentally defeat the pending state, which a
 * plain `opacity: 0` rule (specificity 0-1-0) would lose to.
 *
 * `animation-name: var(--ain-name)` is the second gate: with the property unset
 * the declaration resolves to `none`, so even a stray `data-anim-state` animates
 * nothing.
 *
 * ## Where preset meaning lives
 *
 * All of it, here. The serialized runtime cannot import (`String(fn)`), so any
 * preset table inside it would be an uncheckable second copy of the vocabulary.
 * Instead the runtime writes only generic custom properties — a duration, a
 * delay, a signed x/y offset, an intensity, clip insets, a transform origin —
 * and every preset-specific value is derived from those in CSS:
 *
 *     [data-anim-in="blur"] { --ain-name: srg-anim-blur;
 *                             --ain-b: calc(var(--ain-i, 50) / 100 * 16px) }
 *
 * `animation-css.test.ts` asserts that every preset in `PRESETS` has a matching
 * `@keyframes` and that no emitted `@keyframes` is unreferenced, which is what
 * stops the taxonomy and the stylesheet drifting apart.
 *
 * ## Reduced motion
 *
 * `animation: none` alone is enough, and the restraint is deliberate. With no
 * animation applied, an element renders exactly as its own CSS declares — its
 * resting state — so there is no need to force `opacity`, `transform` or
 * `filter`, and no risk of overriding a designer's intentional half-opaque
 * overlay. The runtime also bails on the same media query, so this block is the
 * belt, not the braces.
 */

import { PRESETS, type Preset, type SlotId } from "./vocabulary";

/** Custom-property prefix per slot. Keeps the three lifecycles independent. */
const VAR = { in: "--ain", loop: "--alp", out: "--aout" } as const;

/* ------------------------------------------------------------------ *
 * Per-preset rules
 * ------------------------------------------------------------------ */

/**
 * The declarations a preset contributes beyond naming its keyframe.
 *
 * Intensity is a 0–100 dial in the panel; each preset decides what that means in
 * its own units. Keeping the mapping here rather than in the panel means a
 * designer's "50" always produces the same motion no matter which surface set it.
 */
const PRESET_VARS: Record<string, string> = {
  // Entrance
  "zoom-soft": "--ain-s:calc(1 - var(--ain-i, 50) / 100 * 0.12)",
  settle: "--ain-s:calc(1 + var(--ain-i, 50) / 100 * 0.12)",
  blur: "--ain-b:calc(var(--ain-i, 50) / 100 * 16px)",
  bloom:
    "--ain-b:calc(var(--ain-i, 50) / 100 * 20px);--ain-s:calc(1 + var(--ain-i, 50) / 100 * 0.08)",
  // `transform-origin` is inert without a transform, so setting it on every
  // Draw element rather than only while playing costs nothing.
  draw: "transform-origin:var(--ain-ox, center) var(--ain-oy, bottom)",
  // A leaf turns about its stem, not its centre.
  wiggle: "transform-origin:center bottom",
  // Exit
  shrink: "--aout-s:calc(1 - var(--aout-i, 50) / 100 * 0.08)",
  "blur-out": "--aout-b:calc(var(--aout-i, 50) / 100 * 16px)",
};

const presetRule = (preset: Preset): string => {
  const prefix = VAR[preset.slot];
  const extra = PRESET_VARS[preset.id];
  return `[data-anim-${preset.slot}="${preset.id}"]{${prefix}-name:${preset.keyframe}${extra ? `;${extra}` : ""}}`;
};

/* ------------------------------------------------------------------ *
 * Keyframes
 * ------------------------------------------------------------------ */

/**
 * Every loop starts and ends at identity.
 *
 * That is what makes the entrance → loop handoff seamless (rule E1): the
 * entrance finishes at `transform: none`, which is exactly frame 0 of the loop,
 * so no reset is needed and nothing jumps. It is also why none of these use
 * `animation-direction: alternate` — the return trip is inside the keyframe.
 */
const KEYFRAMES: Record<string, string> = {
  "srg-anim-fade": "from{opacity:0}to{opacity:1}",

  "srg-anim-move":
    "from{opacity:0;transform:translate3d(var(--ain-dx, 0px),var(--ain-dy, 24px),0)}" +
    "to{opacity:1;transform:none}",

  "srg-anim-scale":
    "from{opacity:0;transform:scale(var(--ain-s, 0.94))}" +
    "to{opacity:1;transform:none}",

  "srg-anim-blur":
    "from{opacity:0;filter:blur(var(--ain-b, 8px))}" +
    "to{opacity:1;filter:blur(0)}",

  "srg-anim-bloom":
    "from{opacity:0;filter:blur(var(--ain-b, 10px));transform:scale(var(--ain-s, 1.04))}" +
    "to{opacity:1;filter:blur(0);transform:none}",

  "srg-anim-unveil":
    "from{clip-path:inset(var(--ain-ct, 100%) var(--ain-cr, 0%) var(--ain-cb, 0%) var(--ain-cl, 0%));" +
    "transform:translate3d(var(--ain-dx, 0px),var(--ain-dy, 24px),0)}" +
    "to{clip-path:inset(0% 0% 0% 0%);transform:none}",

  "srg-anim-curtain":
    "from{clip-path:inset(var(--ain-ct, 0%) var(--ain-cr, 0%) var(--ain-cb, 0%) var(--ain-cl, 100%))}" +
    "to{clip-path:inset(0% 0% 0% 0%)}",

  "srg-anim-draw":
    "from{opacity:0;transform:scale(var(--ain-sx, 0),var(--ain-sy, 1))}" +
    "to{opacity:1;transform:none}",

  "srg-anim-float":
    "0%,100%{transform:none}" +
    "50%{transform:translate3d(0,calc(var(--alp-i, 50) / 100 * -12px),0)}",

  "srg-anim-breathe":
    "0%,100%{transform:none}" +
    "50%{transform:scale(calc(1 + var(--alp-i, 50) / 100 * 0.06))}",

  "srg-anim-sway":
    "0%,100%{transform:none}" +
    "25%{transform:rotate(calc(var(--alp-i, 50) / 100 * 3deg))}" +
    "75%{transform:rotate(calc(var(--alp-i, 50) / 100 * -3deg))}",

  // Uneven stops on purpose. Evenly spaced ones read as a metronome, which is
  // exactly what a leaf in a breeze does not do; the small drift alongside the
  // rotation is what stops it looking like a hinge.
  "srg-anim-wiggle":
    "0%,100%{transform:none}" +
    "15%{transform:rotate(calc(var(--alp-i, 50) / 100 * 5deg)) translate3d(calc(var(--alp-i, 50) / 100 * 2px),calc(var(--alp-i, 50) / 100 * -1px),0)}" +
    "32%{transform:rotate(calc(var(--alp-i, 50) / 100 * -3deg)) translate3d(calc(var(--alp-i, 50) / 100 * -1px),calc(var(--alp-i, 50) / 100 * 1px),0)}" +
    "54%{transform:rotate(calc(var(--alp-i, 50) / 100 * 6deg)) translate3d(calc(var(--alp-i, 50) / 100 * 3px),0,0)}" +
    "71%{transform:rotate(calc(var(--alp-i, 50) / 100 * -2deg)) translate3d(calc(var(--alp-i, 50) / 100 * -1px),calc(var(--alp-i, 50) / 100 * -1px),0)}" +
    "88%{transform:rotate(calc(var(--alp-i, 50) / 100 * 3deg)) translate3d(calc(var(--alp-i, 50) / 100 * 1px),0,0)}",

  "srg-anim-glow":
    "0%,100%{opacity:1}50%{opacity:calc(1 - var(--alp-i, 50) / 100 * 0.4)}",

  "srg-anim-twinkle":
    "0%,100%{opacity:1}50%{opacity:calc(1 - var(--alp-i, 50) / 100 * 0.85)}",

  "srg-anim-nudge":
    "0%,100%{transform:none}" +
    "50%{transform:translate3d(0,calc(var(--alp-i, 50) / 100 * 16px),0)}",

  "srg-anim-kenburns":
    "0%,100%{transform:none}" +
    "50%{transform:scale(calc(1 + var(--alp-i, 50) / 100 * 0.16)) " +
    "translate3d(calc(var(--alp-i, 50) / 100 * -3%),calc(var(--alp-i, 50) / 100 * 2%),0)}",

  "srg-anim-fade-out": "from{opacity:1}to{opacity:0}",

  "srg-anim-sink":
    "from{opacity:1;transform:none}" +
    "to{opacity:0;transform:translate3d(var(--aout-dx, 0px),var(--aout-dy, 16px),0)}",

  "srg-anim-shrink":
    "from{opacity:1;transform:none}" +
    "to{opacity:0;transform:scale(var(--aout-s, 0.96))}",

  "srg-anim-blur-out":
    "from{opacity:1;filter:blur(0)}" +
    "to{opacity:0;filter:blur(var(--aout-b, 8px))}",
};

/** Every keyframe name the vocabulary can ask for. Used by the drift test. */
export const KEYFRAME_NAMES: readonly string[] = Object.keys(KEYFRAMES);

/* ------------------------------------------------------------------ *
 * Base rules
 * ------------------------------------------------------------------ */

/**
 * The three lifecycle blocks.
 *
 * `pending` and `entering` share one rule and differ only in play state, so the
 * browser never has to re-resolve the animation when it starts — it un-pauses
 * the one it was already holding at frame 0.
 */
const BASE_IN =
  '[data-anim-in][data-anim-state="pending"],[data-anim-in][data-anim-state="entering"]{' +
  "animation-name:var(--ain-name);" +
  "animation-duration:var(--ain-d, 700ms);" +
  "animation-delay:var(--ain-dl, 0ms);" +
  "animation-timing-function:var(--ain-e, cubic-bezier(0.22, 1, 0.36, 1));" +
  "animation-fill-mode:both}" +
  '[data-anim-in][data-anim-state="pending"]{animation-play-state:paused}';

const BASE_LOOP =
  '[data-anim-loop][data-anim-state="looping"]{' +
  "animation-name:var(--alp-name);" +
  "animation-duration:var(--alp-d, 4000ms);" +
  "animation-timing-function:ease-in-out;" +
  "animation-iteration-count:infinite}" +
  // The runtime stamps `data-anim-off` when a looping element scrolls away. A
  // loop nobody can see still burns a compositor frame every 16ms, which on a
  // mid-range Android is the difference between a smooth scroll and a stuttery
  // one.
  '[data-anim-loop][data-anim-state="looping"][data-anim-off]{animation-play-state:paused}';

const BASE_OUT =
  '[data-anim-out][data-anim-state="leaving"]{' +
  "animation-name:var(--aout-name);" +
  "animation-duration:var(--aout-d, 500ms);" +
  "animation-delay:var(--aout-dl, 0ms);" +
  "animation-timing-function:var(--aout-e, cubic-bezier(0.65, 0, 0.35, 1));" +
  "animation-fill-mode:both}";

const REDUCED_MOTION =
  "@media (prefers-reduced-motion: reduce){" +
  "[data-anim-in],[data-anim-loop],[data-anim-out]{animation:none !important}}";

const BASE_FOR_SLOT: Record<SlotId, string> = {
  in: BASE_IN,
  loop: BASE_LOOP,
  out: BASE_OUT,
};

/* ------------------------------------------------------------------ *
 * The builder
 * ------------------------------------------------------------------ */

/**
 * The stylesheet for a page that uses exactly `used`.
 *
 * Returns `""` for an empty set, so a page with no animation adds no bytes at
 * all. Emission order is base rules → preset rules → keyframes → reduced motion;
 * within each group, `PRESETS` order, so the output is deterministic and diffable.
 */
export const buildAnimationCss = (used: Iterable<string>): string => {
  const ids = new Set(used);
  if (!ids.size) return "";

  const presets = PRESETS.filter((preset) => ids.has(preset.id));
  if (!presets.length) return "";

  const slots = new Set(presets.map((preset) => preset.slot));
  const keyframes = new Set(presets.map((preset) => preset.keyframe));

  const parts: string[] = [];

  for (const slot of ["in", "loop", "out"] as const) {
    if (slots.has(slot)) parts.push(BASE_FOR_SLOT[slot]);
  }

  for (const preset of presets) parts.push(presetRule(preset));

  for (const name of keyframes) {
    const body = KEYFRAMES[name];
    // A preset naming a keyframe that does not exist is a programming error the
    // drift test catches; at runtime, skipping it degrades to no animation
    // rather than to emitting `@keyframes undefined`.
    if (body) parts.push(`@keyframes ${name}{${body}}`);
  }

  parts.push(REDUCED_MOTION);

  return parts.join("");
};
