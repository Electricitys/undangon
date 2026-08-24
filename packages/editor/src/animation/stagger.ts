import { ANIM_ATTR } from "./vocabulary";

/**
 * Which descendants a container's stagger would move.
 *
 * ## ⚠️ This mirrors `runtime.ts`'s `applyStagger`, and the two must agree
 *
 * The runtime cannot import — it is serialized with `String(fn)` and shipped as
 * a `<script>` — so its membership test is written inline there:
 *
 * ```js
 * if (candidates[t].closest("[data-anim-stagger]") !== container) continue;
 * ```
 *
 * That reads as: a candidate belongs to the **nearest** stagger container above
 * it, so a nested stagger owns its own rows and the two never compound. Note
 * `closest` includes the element itself, so a candidate that is *also* a stagger
 * container owns itself and is excluded from the outer one.
 *
 * This function answers the same question one step earlier — *before* the
 * container has the attribute — because the panel needs to know whether to offer
 * the control at all. It is exercised against the same fixtures in
 * `stagger.test.ts`, which is what keeps the two honest.
 */
export const staggerTargets = (container: Element): Element[] => {
  const candidates = container.querySelectorAll(`[${ANIM_ATTR.in}]`);
  const owned: Element[] = [];

  for (const candidate of Array.from(candidates)) {
    // The candidate owning itself — `closest` would stop there.
    if (candidate.hasAttribute(ANIM_ATTR.stagger)) continue;

    // Anything between the two claiming it first.
    let node = candidate.parentElement;
    while (node && node !== container) {
      if (node.hasAttribute(ANIM_ATTR.stagger)) break;
      node = node.parentElement;
    }
    if (node === container) owned.push(candidate);
  }

  return owned;
};

/**
 * The floor for offering a stagger at all.
 *
 * One element cannot be staggered against anything, and the runtime agrees —
 * `if (targets.length < 2 …) continue`. Offering the control to a container of
 * one would be a slider that provably does nothing.
 */
export const STAGGER_MIN_TARGETS = 2;

/** Whether a stagger control would mean anything on this container. */
export const canStagger = (container: Element): boolean =>
  staggerTargets(container).length >= STAGGER_MIN_TARGETS;
