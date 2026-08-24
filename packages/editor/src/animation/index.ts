/**
 * Animation — entrance, loop and exit motion for any component.
 *
 * Configuration lives in `data-anim-*` attributes on the component
 * (`vocabulary.ts`), the meaning of every preset lives in one hand-authored
 * stylesheet (`animation-css.ts`), and a single generic script drives the
 * lifecycle (`runtime.ts`). `collect.ts` is what the public render path calls:
 * it reads the rendered markup and returns the CSS and script that markup needs,
 * or `null` if it needs none.
 *
 * See `docs/features/animation.md` and ADR 0015.
 */

export {
  ANIM_ATTR,
  ANIM_RUNTIME_ATTR,
  BLUR_PRESETS,
  DEFAULT_ENTRANCE,
  DEFAULT_TRIGGER,
  DIRECTIONS,
  EASINGS,
  EMPTY_ANIMATION,
  PARAM_RANGE,
  PRESETS,
  TIME_UNITS,
  TRIGGERS,
  TYPED_MAX,
  clampToRange,
  clampTyped,
  decodeOpts,
  durationRange,
  easingValue,
  encodeOpts,
  findPreset,
  hasAnimation,
  parseTimeInput,
  presetsForSlot,
  readAnimation,
  readAnimationAttributes,
  slotDefaults,
  writeAnimation,
  type AnimationConfig,
  type DirectionId,
  type EasingId,
  type ParamId,
  type Preset,
  type Range,
  type SlotConfig,
  type SlotId,
  type TriggerId,
} from "./vocabulary";

export { KEYFRAME_NAMES, buildAnimationCss } from "./animation-css";
export { animationScript, runtimeConfig, srgAnimRuntime } from "./runtime";
export {
  collectAnimationAssets,
  usedPresets,
  type AnimationAssets,
} from "./collect";
