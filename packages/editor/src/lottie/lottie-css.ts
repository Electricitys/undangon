import {
  LOTTIE_ATTR,
  LOTTIE_FIT_COVER_TOKEN,
  LOTTIE_MOUNT_ATTR,
  LOTTIE_OPTS_ATTR,
  LOTTIE_POSTER_ATTR,
  LOTTIE_RATIO_VAR,
  LOTTIE_STATE_ATTR,
} from "./vocabulary";

/**
 * The Lottie block's stylesheet, and the safety argument it encodes.
 *
 * ## The invariant, stated against ADR 0015
 *
 * Animation's rule is *nothing may be hidden by CSS*, because a published page is
 * injected with `dangerouslySetInnerHTML` and an element hidden by something that
 * can fail is a blank wedding invitation. A Lottie cannot honour that literally —
 * it is a third-party player fetched over the network, so the artwork genuinely
 * does depend on JavaScript.
 *
 * It honours the property the rule protects, the same way the loading screen does
 * (ADR 0018): by inverting which side the script sits on.
 *
 * | | animation | Lottie block |
 * |---|---|---|
 * | what is visible with no JS | everything (nothing was hidden) | the **poster**, an ordinary `<img>` |
 * | what the script does | reveals | *replaces* the poster with motion |
 * | script blocked, 404, or slow | page renders complete | a still illustration |
 *
 * The poster is therefore not a nicety, it is the feature's floor. Every rule
 * below that touches it hides it **only** in the `state="ready"` direction — a
 * state nothing but the runtime writes, and only after the player has drawn a
 * first frame over the top. There is no path through this stylesheet that hides
 * the poster without something already covering it.
 *
 * ## Why the aspect ratio is not set here
 *
 * `{@link LOTTIE_RATIO_VAR}` is written as a **component style** when the asset
 * is picked, so it lands in the project's own CSS at that instance's id. Setting
 * the ratio from this sheet instead would mean one shared rule, emitted after the
 * project's rules, beating a designer's Style Manager sizing on every block at
 * once. The fallback here is only for a block whose asset was never chosen.
 *
 * ## Why `object-fit` is selected out of the options attribute
 *
 * The poster's framing and the player's `preserveAspectRatio` have to agree, or
 * the handover from still to motion visibly jumps. The runtime knows the option,
 * but the poster is on screen long before the runtime is — so the stylesheet
 * reads the same encoded value directly. `{@link LOTTIE_FIT_COVER_TOKEN}` is
 * derived from the encoder's own key table, so the selector cannot drift away
 * from what `encodeLottieOpts` writes.
 */
export const buildLottieCss = (): string => `
[${LOTTIE_ATTR}] {
  position: relative;
  display: block;
  overflow: hidden;
  /* Only reached when no asset has been picked — see the note above. */
  aspect-ratio: var(${LOTTIE_RATIO_VAR}, 1);
}

[${LOTTIE_POSTER_ATTR}] {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 1;
  transition: opacity 240ms linear;
}

[${LOTTIE_ATTR}][${LOTTIE_OPTS_ATTR}*="${LOTTIE_FIT_COVER_TOKEN}"] [${LOTTIE_POSTER_ATTR}] {
  object-fit: cover;
}

[${LOTTIE_MOUNT_ATTR}] {
  position: absolute;
  inset: 0;
}

/*
 * The only rule that hides the poster, and it is gated on a state the runtime
 * writes *after* the player has rendered. No script means no state means the
 * still stays.
 */
[${LOTTIE_ATTR}][${LOTTIE_STATE_ATTR}="ready"] [${LOTTIE_POSTER_ATTR}] {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  /*
   * The runtime returns in its first statement under this setting, so the player
   * is never even fetched and the poster is what a guest sees. This rule only
   * covers the canvas preview, where a designer may have started playback by
   * hand before the setting was applied.
   */
  [${LOTTIE_POSTER_ATTR}] {
    transition: none;
  }
}
`;
