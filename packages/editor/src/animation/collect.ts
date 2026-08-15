/**
 * The animation assets a rendered page needs, derived from the page itself.
 *
 * This is the same shape as `compileTailwindFor` in `apps/web`, and for the same
 * reason: nothing scans the database. Which presets a design uses is only
 * knowable from the markup that came out of the headless render, so that markup
 * is what gets scanned.
 *
 * The important property is the null return. A page with no animation gets no
 * stylesheet and no script — it publishes byte-identical to how it published
 * before this feature existed, which is what makes the feature free for every
 * invitation that does not use it.
 */

import { buildAnimationCss } from "./animation-css";
import { animationScript } from "./runtime";

/**
 * The preset id in `data-anim-in="rise"`, `data-anim-loop="…"`, `data-anim-out="…"`.
 *
 * The `="` immediately after the slot name is what keeps this from matching the
 * companion `data-anim-in-opts="…"` attribute.
 */
const PRESET_ATTR_RE = /data-anim-(?:in|loop|out)="([^"]*)"/g;

/** Every preset id the markup asks for. */
export const usedPresets = (html: string): Set<string> => {
  const found = new Set<string>();
  for (const match of html.matchAll(PRESET_ATTR_RE)) {
    const id = match[1]!.trim();
    if (id) found.add(id);
  }
  return found;
};

export type AnimationAssets = {
  /** Rules and keyframes for exactly the presets this page uses. */
  css: string;
  /** The `<script>` tag, to be emitted *before* the markup. */
  script: string;
};

/**
 * The CSS and script for `html`, or `null` when it animates nothing.
 *
 * Unknown preset ids — from a newer editor, or a hand-edited attribute —
 * contribute nothing: `buildAnimationCss` filters against the vocabulary, so a
 * page naming only unknown presets returns `null` rather than an empty
 * stylesheet plus a runtime with nothing to do.
 */
export const collectAnimationAssets = (html: string): AnimationAssets | null => {
  const used = usedPresets(html);
  if (!used.size) return null;

  const css = buildAnimationCss(used);
  if (!css) return null;

  return { css, script: animationScript() };
};
