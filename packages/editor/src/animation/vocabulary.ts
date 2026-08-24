/**
 * The animation vocabulary — the single source of truth for what can move and
 * how it is configured.
 *
 * Animation is stored as `data-anim-*` **attributes on the component**, not as a
 * new key in the project JSON. That is not a stylistic choice: `data` is closed
 * at the top level in three places at once — `TemplateDataSchema`,
 * `BlockFragmentSchema` and `PROJECT_KEYS` all set `additionalProperties: false`,
 * and the zod save schemas strip unknown keys *silently*, returning 200. A new
 * top-level key would vanish on save with no error to read. Component attributes
 * are open, already serialize, and already survive `serializeBlock`, so a sold
 * block carries its motion with it.
 *
 * ## Why options are packed into one attribute per slot
 *
 * Three slots × six parameters is twenty attributes on a single element, and a
 * repeat clones every one of them onto every row. `data-anim-in-opts="d:700,e:smooth"`
 * says the same thing in one attribute, and only says the parts that differ from
 * the default — an element using the defaults carries no opts attribute at all.
 *
 * ## Why the runtime knows nothing about presets
 *
 * `runtime.ts` is serialized with `String(fn)` and cannot import, so any preset
 * knowledge inside it would be a second copy of this file that no test could
 * compare against. Instead the runtime writes only *generic* custom properties
 * (a duration, a delay, an x/y offset, an intensity) and `animation-css.ts`
 * derives everything preset-specific from them in CSS. That keeps preset meaning
 * in exactly one place, and it is why `PRESETS` carries a `keyframe` field that
 * only the stylesheet reads.
 *
 * Pure and dependency-free at runtime — `Component` is a type-only import — so
 * the panel, the plugin, the collector and the tests can all share it.
 */

import type { Component } from "grapesjs";
import { parseValueInput } from "../components/Editor/components/StyleManager/value-input";

/* ------------------------------------------------------------------ *
 * Attributes
 * ------------------------------------------------------------------ */

/** Every attribute this feature writes to the saved document. */
export const ANIM_ATTR = {
  trigger: "data-anim-trigger",
  in: "data-anim-in",
  inOpts: "data-anim-in-opts",
  loop: "data-anim-loop",
  loopOpts: "data-anim-loop-opts",
  out: "data-anim-out",
  outOpts: "data-anim-out-opts",
  replay: "data-anim-replay",
  stagger: "data-anim-stagger",
} as const;

/**
 * Attributes the runtime writes onto raw DOM, which the model never sees.
 *
 * `data-anim-state` is the one that matters: it is the **only** thing that can
 * hide an element, and only the runtime sets it. That is what makes a page with
 * blocked or failed JavaScript render complete and static rather than blank —
 * see the header of `animation-css.ts`.
 */
export const ANIM_RUNTIME_ATTR = {
  /** On `<html>`, once the runtime has started. Diagnostic, not load-bearing. */
  ready: "data-anim-ready",
  /** Per element: pending | entering | idle | looping | leaving. */
  state: "data-anim-state",
} as const;

/* ------------------------------------------------------------------ *
 * Triggers
 * ------------------------------------------------------------------ */

export type TriggerId = "load" | "view" | "cover";

/**
 * `short` exists because the sidebar is 280px wide and three full phrases will
 * not fit across it. The full `label` stays — it is what the tooltip says, and
 * the short form is meaningless without it.
 */
export const TRIGGERS: readonly {
  id: TriggerId;
  label: string;
  short: string;
  hint: string;
}[] = [
  {
    id: "load",
    label: "Right away",
    short: "Right away",
    hint: "Plays as soon as the page is ready. Use it for anything inside the cover.",
  },
  {
    id: "view",
    label: "When it scrolls into view",
    short: "On scroll",
    hint: "Plays when the guest scrolls it onto the screen.",
  },
  {
    id: "cover",
    label: "When the invitation opens",
    short: "On open",
    hint: "Waits until the guest taps the cover open.",
  },
];

export const DEFAULT_TRIGGER: TriggerId = "view";

/* ------------------------------------------------------------------ *
 * Easing
 * ------------------------------------------------------------------ */

export type EasingId = "smooth" | "gentle" | "even" | "playful";

/**
 * Four named curves, never a bezier field.
 *
 * These strings are duplicated inside the serialized runtime, which cannot
 * import them. `runtime.test.ts` asserts each one appears in `String(runtime)`,
 * so the two cannot drift.
 */
export const EASINGS: readonly {
  id: EasingId;
  label: string;
  value: string;
  hint?: string;
}[] = [
  { id: "smooth", label: "Smooth", value: "cubic-bezier(0.22, 1, 0.36, 1)" },
  { id: "gentle", label: "Gentle", value: "cubic-bezier(0.33, 1, 0.68, 1)" },
  { id: "even", label: "Even", value: "cubic-bezier(0.65, 0, 0.35, 1)" },
  {
    id: "playful",
    label: "Playful",
    value: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    hint: "Overshoots slightly — it will clip inside a container that hides overflow.",
  },
];

export const easingValue = (id: EasingId): string =>
  EASINGS.find((easing) => easing.id === id)?.value ?? EASINGS[0]!.value;

/* ------------------------------------------------------------------ *
 * Direction
 * ------------------------------------------------------------------ */

/**
 * The direction of **travel**, not the side the element starts on.
 *
 * "Up" means it moves upward, so it starts below its resting place. The panel
 * shows arrows, and an arrow pointing where the thing goes is the only reading a
 * non-technical user will guess right.
 */
export type DirectionId = "up" | "down" | "left" | "right";

export const DIRECTIONS: readonly { id: DirectionId; label: string }[] = [
  { id: "up", label: "Up" },
  { id: "down", label: "Down" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
];

/* ------------------------------------------------------------------ *
 * Presets
 * ------------------------------------------------------------------ */

export type SlotId = "in" | "loop" | "out";

export type ParamId =
  | "duration"
  | "delay"
  | "easing"
  | "distance"
  | "direction"
  | "intensity";

export type Preset = {
  id: string;
  label: string;
  slot: SlotId;
  /** The `@keyframes` name in the emitted stylesheet. Presets may share one. */
  keyframe: string;
  /** Which controls the panel shows. Anything absent is not encoded either. */
  params: readonly ParamId[];
  /** Shown under the preset in the panel when it needs a caveat. */
  hint?: string;
};

const IN_BASE = ["duration", "delay", "easing"] as const;

/**
 * Entrance presets.
 *
 * Sized for a wedding invitation — soft, slow, mostly opacity plus a small
 * transform. Anything that reads as a SaaS landing page (bounce, flip, slide
 * with overshoot) is deliberately absent; `playful` easing is the one escape
 * hatch.
 */
const ENTRANCE_PRESETS: readonly Preset[] = [
  {
    id: "fade",
    label: "Fade",
    slot: "in",
    keyframe: "srg-anim-fade",
    params: IN_BASE,
  },
  {
    id: "rise",
    label: "Rise",
    slot: "in",
    keyframe: "srg-anim-move",
    params: [...IN_BASE, "distance"],
  },
  {
    id: "drift",
    label: "Drift",
    slot: "in",
    keyframe: "srg-anim-move",
    params: [...IN_BASE, "distance", "direction"],
  },
  {
    id: "zoom-soft",
    label: "Soft Zoom",
    slot: "in",
    keyframe: "srg-anim-scale",
    params: [...IN_BASE, "intensity"],
  },
  {
    // Shares `srg-anim-scale` with Soft Zoom — the only difference is which side
    // of 1 the starting scale falls on, and that is a custom property.
    id: "settle",
    label: "Settle",
    slot: "in",
    keyframe: "srg-anim-scale",
    params: [...IN_BASE, "intensity"],
  },
  {
    id: "blur",
    label: "Blur In",
    slot: "in",
    keyframe: "srg-anim-blur",
    params: [...IN_BASE, "intensity"],
    hint: "Blur is the most expensive preset — keep it to a couple per screen.",
  },
  {
    id: "bloom",
    label: "Bloom",
    slot: "in",
    keyframe: "srg-anim-bloom",
    params: [...IN_BASE, "intensity"],
    hint: "Blur and scale together. Best on one hero photo, not on body text.",
  },
  {
    id: "unveil",
    label: "Unveil",
    slot: "in",
    keyframe: "srg-anim-unveil",
    params: [...IN_BASE, "distance", "direction"],
  },
  {
    id: "curtain",
    label: "Curtain",
    slot: "in",
    keyframe: "srg-anim-curtain",
    params: [...IN_BASE, "direction"],
  },
  {
    id: "draw",
    label: "Draw",
    slot: "in",
    keyframe: "srg-anim-draw",
    params: [...IN_BASE, "direction"],
    hint: "For rules, dividers and ornaments — it stretches the element from one edge.",
  },
];

/** Ambient loops. All infinite, all paused while off-screen. */
const LOOP_PRESETS: readonly Preset[] = [
  {
    id: "float",
    label: "Float",
    slot: "loop",
    keyframe: "srg-anim-float",
    params: ["duration", "intensity"],
  },
  {
    id: "breathe",
    label: "Breathe",
    slot: "loop",
    keyframe: "srg-anim-breathe",
    params: ["duration", "intensity"],
  },
  {
    id: "sway",
    label: "Sway",
    slot: "loop",
    keyframe: "srg-anim-sway",
    params: ["duration", "intensity"],
  },
  {
    // Sway with the metronome taken out of it. Sway is a clean two-stop
    // rotation, which reads as mechanical on anything organic; this one uses
    // uneven keyframe stops and mixes in a small drift, and pivots from the
    // bottom so a leaf turns about its stem rather than its middle.
    id: "wiggle",
    label: "Wiggle",
    slot: "loop",
    keyframe: "srg-anim-wiggle",
    params: ["duration", "intensity"],
    hint: "Leaves, florals and ornaments moving in a breeze. Slower reads calmer — try 6–8s.",
  },
  {
    id: "glow",
    label: "Glow",
    slot: "loop",
    keyframe: "srg-anim-glow",
    params: ["duration", "intensity"],
  },
  {
    id: "twinkle",
    label: "Twinkle",
    slot: "loop",
    keyframe: "srg-anim-twinkle",
    params: ["duration", "intensity"],
    hint: "Best on several small elements inside a repeat.",
  },
  {
    id: "nudge",
    label: "Nudge",
    slot: "loop",
    keyframe: "srg-anim-nudge",
    params: ["duration", "intensity"],
    hint: "The scroll-down hint — it pushes down and returns.",
  },
  {
    id: "kenburns",
    label: "Ken Burns",
    slot: "loop",
    keyframe: "srg-anim-kenburns",
    params: ["duration", "intensity"],
    hint: "One per invitation, on the cover or hero photo.",
  },
];

/** Exits, each the named inverse of an entrance so the pair reads obviously. */
const EXIT_PRESETS: readonly Preset[] = [
  {
    id: "fade-out",
    label: "Fade Out",
    slot: "out",
    keyframe: "srg-anim-fade-out",
    params: IN_BASE,
  },
  {
    id: "sink",
    label: "Sink",
    slot: "out",
    keyframe: "srg-anim-sink",
    params: [...IN_BASE, "distance", "direction"],
  },
  {
    id: "shrink",
    label: "Shrink",
    slot: "out",
    keyframe: "srg-anim-shrink",
    params: [...IN_BASE, "intensity"],
  },
  {
    id: "blur-out",
    label: "Blur Out",
    slot: "out",
    keyframe: "srg-anim-blur-out",
    params: [...IN_BASE, "intensity"],
  },
];

export const PRESETS: readonly Preset[] = [
  ...ENTRANCE_PRESETS,
  ...LOOP_PRESETS,
  ...EXIT_PRESETS,
];

export const presetsForSlot = (slot: SlotId): readonly Preset[] =>
  PRESETS.filter((preset) => preset.slot === slot);

export const findPreset = (
  slot: SlotId,
  id: string | null | undefined,
): Preset | null =>
  (id && PRESETS.find((preset) => preset.slot === slot && preset.id === id)) ||
  null;

/** The preset a fresh entrance starts on — one click to a visible result. */
export const DEFAULT_ENTRANCE = "rise";

/** Presets using `filter: blur()`, which is not free on a mid-range phone. */
export const BLUR_PRESETS: readonly string[] = ["blur", "bloom", "blur-out"];

/* ------------------------------------------------------------------ *
 * Parameters
 * ------------------------------------------------------------------ */

export type Range = { min: number; max: number; step: number; unit: string };

export const PARAM_RANGE: Record<
  "duration" | "loopDuration" | "delay" | "distance" | "intensity" | "stagger",
  Range
> = {
  duration: { min: 150, max: 2000, step: 50, unit: "ms" },
  loopDuration: { min: 1000, max: 20000, step: 500, unit: "ms" },
  delay: { min: 0, max: 2000, step: 50, unit: "ms" },
  distance: { min: 8, max: 120, step: 4, unit: "px" },
  intensity: { min: 0, max: 100, step: 1, unit: "" },
  stagger: { min: 0, max: 600, step: 20, unit: "ms" },
};

/** What a typed time may be spelled in. Bare numbers mean the first one. */
export const TIME_UNITS = ["ms", "s"] as const;

/** The range a slot's duration slider uses — loops run much longer. */
export const durationRange = (slot: SlotId): Range =>
  slot === "loop" ? PARAM_RANGE.loopDuration : PARAM_RANGE.duration;

/**
 * A slot's resolved configuration. Every field is always present — the panel
 * shows only the ones the chosen preset declares in `params`, and `encodeOpts`
 * writes only those.
 */
export type SlotConfig = {
  preset: string;
  duration: number;
  delay: number;
  easing: EasingId;
  distance: number;
  direction: DirectionId;
  intensity: number;
};

type SlotParams = Omit<SlotConfig, "preset">;

const SLOT_DEFAULTS: Record<SlotId, SlotParams> = {
  in: {
    duration: 700,
    delay: 0,
    easing: "smooth",
    distance: 24,
    direction: "up",
    intensity: 50,
  },
  loop: {
    duration: 4000,
    delay: 0,
    easing: "even",
    distance: 24,
    direction: "up",
    intensity: 50,
  },
  out: {
    duration: 500,
    delay: 0,
    easing: "even",
    distance: 16,
    direction: "down",
    intensity: 50,
  },
};

export const slotDefaults = (slot: SlotId, preset: string): SlotConfig => ({
  preset,
  ...SLOT_DEFAULTS[slot],
});

/* ------------------------------------------------------------------ *
 * Encoding
 * ------------------------------------------------------------------ */

/** Short keys, because these are cloned onto every row of a repeat. */
const OPT_KEY = {
  duration: "d",
  delay: "dl",
  easing: "e",
  distance: "dist",
  direction: "dir",
  intensity: "i",
} as const satisfies Record<ParamId, string>;

/** Each parameter names the `SlotConfig` field it reads and writes. */
const PARAM_FIELD = {
  duration: "duration",
  delay: "delay",
  easing: "easing",
  distance: "distance",
  direction: "direction",
  intensity: "intensity",
} as const satisfies Record<ParamId, keyof SlotParams>;

/**
 * Holds a number inside a range, rounded to a whole unit.
 *
 * Exported because the panel's typed inputs must clamp to exactly the same
 * bounds `decodeOpts` does. A field that accepted 5000ms where storage clamps to
 * 2000 would show the designer a value that silently changed the next time the
 * document was opened.
 */
export const clampToRange = (value: number, range: Range): number =>
  Math.min(range.max, Math.max(range.min, Math.round(value)));

const clamp = clampToRange;

/**
 * The ceiling a **typed** value may reach, well past the slider's.
 *
 * A slider's range is a suggestion — the span where the useful values live, and
 * where dragging should feel proportionate. It is not a law, and treating it as
 * one is what made the numeric box beside it read as broken: a designer typed
 * `8s` into a duration and watched it become `2s`.
 *
 * So the box clamps here instead, and the slider simply pegs at its own end when
 * the value has outrun it. These are the honest limits — a 30-second entrance is
 * already absurd, and past that a typo is the likeliest explanation.
 */
export const TYPED_MAX: Record<keyof typeof PARAM_RANGE, number> = {
  duration: 30_000,
  loopDuration: 60_000,
  delay: 30_000,
  distance: 400,
  intensity: 100,
  stagger: 5_000,
};

/** Which range a parameter's slider uses — the floor still comes from here. */
const RANGE_OF: Record<keyof typeof TYPED_MAX, Range> = PARAM_RANGE;

/**
 * Clamps a typed value: the slider's floor, but {@link TYPED_MAX}'s ceiling.
 *
 * Rounded, because storage is whole milliseconds — see {@link parseTimeInput}.
 */
export const clampTyped = (
  value: number,
  param: keyof typeof TYPED_MAX,
): number =>
  Math.min(
    TYPED_MAX[param],
    Math.max(RANGE_OF[param].min, Math.round(value)),
  );

/**
 * Reads a typed time into **canonical milliseconds**, or `null` for nonsense.
 *
 * Accepts `700`, `700ms`, `1.5s`, `.5s` and the relative forms `+200` / `-0.1s`,
 * which adjust `current` rather than replacing it. A bare number is milliseconds,
 * because that is what every stored value has always been.
 *
 * ## ⚠️ Milliseconds are canonical, and `s` never reaches storage
 *
 * The unit is an *input* affordance and nothing more. Three separate places
 * downstream assume a bare ms integer and would break quietly on a unit-carrying
 * string: `runtime.ts` appends the unit itself (`into.d + "ms"`, which would
 * yield `1.5sms`); `applyStagger` does `parseFloat` on the custom property it
 * just wrote, so a value of `0.7s` would be read as 0.7 **ms**; and the published
 * -page e2e pins the literal `d:150`. Normalising here — once, at the edge — is
 * what keeps all three true.
 *
 * Parsing is delegated to the Style panel's `parseValueInput`, which is pure and
 * imports nothing, so the two typed-number surfaces in the editor agree about
 * what `+200` and `1.5` mean.
 */
export const parseTimeInput = (
  text: string,
  current: number,
): number | null => {
  const parsed = parseValueInput(text, { units: TIME_UNITS });

  /** `s` is a thousand of the unit we store in; everything else is already it. */
  const toMs = (value: number, unit: string): number =>
    unit === "s" ? value * 1000 : value;

  switch (parsed.kind) {
    case "number":
      return toMs(parsed.value, parsed.unit);
    case "relative":
      return current + toMs(parsed.delta, parsed.unit);
    default:
      // `empty`, `keyword` and `raw` — including any unit outside TIME_UNITS,
      // which `parseValueInput` reports as `raw` rather than guessing.
      return null;
  }
};

const clampNumber = (raw: string, range: Range, fallback: number): number => {
  const value = Number(raw);
  return Number.isFinite(value) ? clamp(value, range) : fallback;
};

/**
 * Reads a stored number, clamped to the **typed** ceiling rather than the
 * slider's.
 *
 * ⚠️ Not a nicety. An attribute may legitimately carry `d:8000` now, and clamping
 * a decode to the slider's 2000 would show the designer a value that silently
 * changed the moment the document was reopened — the same class of bug as a
 * switch that will not switch.
 */
const clampTypedNumber = (
  raw: string,
  param: keyof typeof TYPED_MAX,
  fallback: number,
): number => {
  const value = Number(raw);
  return Number.isFinite(value) ? clampTyped(value, param) : fallback;
};

const isEasing = (value: string): value is EasingId =>
  EASINGS.some((easing) => easing.id === value);

const isDirection = (value: string): value is DirectionId =>
  DIRECTIONS.some((direction) => direction.id === value);

/**
 * Packs a slot's non-default parameters into `"d:900,e:gentle"`.
 *
 * Only parameters the preset actually declares are written, and only when they
 * differ from the slot default — so an element on the defaults carries no opts
 * attribute at all, and switching preset never strands a `dist` on a preset that
 * has no distance.
 */
export const encodeOpts = (slot: SlotId, config: SlotConfig): string => {
  const preset = findPreset(slot, config.preset);
  if (!preset) return "";

  const defaults = SLOT_DEFAULTS[slot];
  const parts: string[] = [];

  for (const param of preset.params) {
    const field = PARAM_FIELD[param];
    if (config[field] === defaults[field]) continue;
    parts.push(`${OPT_KEY[param]}:${config[field]}`);
  }

  return parts.join(",");
};

/**
 * Reads `"d:900,e:gentle"` back into a full config.
 *
 * Deliberately forgiving: unknown keys are dropped, non-numeric numbers and
 * unknown enum values fall back to the default, and out-of-range numbers clamp.
 * A document can reach here from an older vocabulary, a hand-edited attribute or
 * a designer's copy-paste, and none of those should produce anything worse than
 * a preset playing at its default speed.
 */
export const decodeOpts = (
  slot: SlotId,
  preset: string,
  raw: string | null | undefined,
): SlotConfig => {
  const config = slotDefaults(slot, preset);
  if (!raw) return config;

  for (const part of raw.split(",")) {
    const separator = part.indexOf(":");
    if (separator < 0) continue;

    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    switch (key) {
      /*
       * ⚠️ Decoded against the **typed** ceiling, not the slider's. A designer may
       * have typed `8s`, and a decode that clamped to the slider's 2000 would show
       * them a different number every time the document reopened.
       */
      case OPT_KEY.duration:
        config.duration = clampTypedNumber(
          value,
          slot === "loop" ? "loopDuration" : "duration",
          config.duration,
        );
        break;
      case OPT_KEY.delay:
        config.delay = clampTypedNumber(value, "delay", config.delay);
        break;
      case OPT_KEY.distance:
        config.distance = clampTypedNumber(value, "distance", config.distance);
        break;
      case OPT_KEY.intensity:
        config.intensity = clampNumber(
          value,
          PARAM_RANGE.intensity,
          config.intensity,
        );
        break;
      case OPT_KEY.easing:
        if (isEasing(value)) config.easing = value;
        break;
      case OPT_KEY.direction:
        if (isDirection(value)) config.direction = value;
        break;
      default:
        break;
    }
  }

  return config;
};

/* ------------------------------------------------------------------ *
 * Reading and writing a component
 * ------------------------------------------------------------------ */

export type AnimationConfig = {
  trigger: TriggerId;
  in: SlotConfig | null;
  loop: SlotConfig | null;
  out: SlotConfig | null;
  /** Replay every time the element re-enters view. Required for an exit. */
  replay: boolean;
  /** Milliseconds between children, on a container. `null` when unset. */
  stagger: number | null;
};

export const EMPTY_ANIMATION: AnimationConfig = {
  trigger: DEFAULT_TRIGGER,
  in: null,
  loop: null,
  out: null,
  replay: false,
  stagger: null,
};

/** Whether anything at all is configured. Drives the panel's dot indicator. */
export const hasAnimation = (config: AnimationConfig): boolean =>
  // `config.stagger` is truthiness-tested for the same reason `writeAnimation`
  // clears it: a stagger of zero moves nothing and is not a configuration.
  Boolean(config.in || config.loop || config.out || config.stagger);

const attributeString = (
  attributes: Record<string, unknown>,
  name: string,
): string | null => {
  const value = attributes[name];
  return typeof value === "string" && value ? value : null;
};

const readSlot = (
  attributes: Record<string, unknown>,
  slot: SlotId,
  presetAttr: string,
  optsAttr: string,
): SlotConfig | null => {
  const id = attributeString(attributes, presetAttr);
  // An unknown preset id reads as "no animation" rather than as a broken one.
  if (!id || !findPreset(slot, id)) return null;
  return decodeOpts(slot, id, attributeString(attributes, optsAttr));
};

export const readAnimationAttributes = (
  attributes: Record<string, unknown>,
): AnimationConfig => {
  const trigger = attributeString(attributes, ANIM_ATTR.trigger);
  const stagger = attributeString(attributes, ANIM_ATTR.stagger);

  return {
    trigger: TRIGGERS.some((entry) => entry.id === trigger)
      ? (trigger as TriggerId)
      : DEFAULT_TRIGGER,
    in: readSlot(attributes, "in", ANIM_ATTR.in, ANIM_ATTR.inOpts),
    loop: readSlot(attributes, "loop", ANIM_ATTR.loop, ANIM_ATTR.loopOpts),
    out: readSlot(attributes, "out", ANIM_ATTR.out, ANIM_ATTR.outOpts),
    replay: attributeString(attributes, ANIM_ATTR.replay) === "1",
    stagger:
      stagger === null
        ? null
        : clampTypedNumber(stagger, "stagger", PARAM_RANGE.stagger.min),
  };
};

export const readAnimation = (component: Component): AnimationConfig =>
  readAnimationAttributes(component.getAttributes() as Record<string, unknown>);

/**
 * Writes a whole configuration onto a component.
 *
 * ## Why removal needs `skipWatcherUpdates`
 *
 * GrapesJS's two attribute methods look symmetrical and are not.
 * `addAttributes` reads the previous attributes back through
 * `dataResolverWatchers.getValueOrResolver`, so a sibling `data-variable`
 * binding is re-attached unharmed. `removeAttributes` reads them through plain
 * `getAttributes()`, which returns *evaluated* values, and writes those back —
 * permanently replacing the resolver with whatever it resolved to at that
 * instant. It is the same trap `initClasses` sets, documented in
 * `docs/features/invitation-sections.md` and pinned by
 * `render/attribute-resolver.test.ts`, and it would silently unbind a
 * countdown's date the first time somebody animated the block around it.
 *
 * `{ skipWatcherUpdates: true }` is what makes removal safe: the key goes and
 * the watcher stays.
 *
 * ## Why removal is not just `addAttributes({ key: undefined })`
 *
 * That looks like it works — the key vanishes from `getAttributes()`, from
 * `getHtml()`, and from the saved JSON, because `JSON.stringify` drops
 * undefined-valued keys. But the key is still *in* the model's attributes
 * object, and `ComponentView.updateAttributes` writes it to the canvas DOM as
 * the literal string `"undefined"`. The whole feature looked correct headlessly
 * and put `data-anim-loop="undefined"` on every element a designer touched.
 *
 * Attributes that are off are removed rather than written empty, so a component
 * with no animation serializes exactly as it did before this feature existed.
 */
export const writeAnimation = (
  component: Component,
  config: AnimationConfig,
): void => {
  const set: Record<string, string> = {};
  const unset: string[] = [];

  const put = (name: string, value: string | null) => {
    if (value) set[name] = value;
    else unset.push(name);
  };

  const slot = (
    id: SlotId,
    value: SlotConfig | null,
    presetAttr: string,
    optsAttr: string,
  ) => {
    put(presetAttr, value ? value.preset : null);
    put(optsAttr, value ? encodeOpts(id, value) || null : null);
  };

  slot("in", config.in, ANIM_ATTR.in, ANIM_ATTR.inOpts);
  slot("loop", config.loop, ANIM_ATTR.loop, ANIM_ATTR.loopOpts);
  slot("out", config.out, ANIM_ATTR.out, ANIM_ATTR.outOpts);

  // A trigger and a replay flag only mean anything when something plays on
  // them — a loop restarts on its own, and neither says anything at all with no
  // slots filled. Writing them regardless left `data-anim-replay="1"` on an
  // element the panel already reported as having no animation.
  const plays = Boolean(config.in || config.out);
  put(ANIM_ATTR.trigger, plays ? config.trigger : null);
  put(ANIM_ATTR.replay, plays && config.replay ? "1" : null);
  /*
   * ⚠️ Zero is not a stagger, it is the absence of one. `String(0)` is `"0"`,
   * which `put` sees as a value and writes — so dragging the slider back to its
   * minimum used to leave an inert `data-anim-stagger="0"` behind, which
   * `hasAnimation` then counted as a configured animation. Falsy clears.
   */
  put(ANIM_ATTR.stagger, config.stagger ? String(config.stagger) : null);

  const present = component.getAttributes();
  const toRemove = unset.filter((name) => name in present);

  // Only when there is something to remove — an untouched component should not
  // be written to at all.
  if (toRemove.length) {
    component.removeAttributes(toRemove, {
      skipWatcherUpdates: true,
    } as Parameters<Component["removeAttributes"]>[1]);
  }
  if (Object.keys(set).length) component.addAttributes(set);
};
