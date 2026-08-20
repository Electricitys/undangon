/**
 * What a self-hosted media node *is* — audio, video, or video with its sound —
 * and everything that follows from the answer.
 *
 * ## Why one component instead of two
 *
 * There was no audio component. Background music on an invitation is a hidden
 * `<video>` inside the cover block, started when the guest presses "Buka
 * Undangan" because that tap is the only moment a browser will let audio play at
 * all. A separate audio type would have been a second thing that is a `<video>`
 * underneath, with its own traits, its own picker and its own bugs.
 *
 * So a self-hosted media node is **one** GrapesJS `video` with
 * `provider: "so"`, and this enum is the single trait that says how it should
 * behave. That also means the same node can be re-pointed at a video file
 * without being deleted and rebuilt, which is what a designer actually does.
 *
 * ## The preset, and why it is applied on change and not on load
 *
 * `muted`, `loop`, `controls` and `autoplay` are traits of their own — a
 * designer can set any of them. Re-deriving them from the mode on every load
 * would quietly undo that on the next reload, which is the kind of silent
 * rewrite this codebase treats as a defect.
 *
 * So switching the mode applies {@link MEDIA_MODE_PRESET} once, as a starting
 * point, and after that the individual traits win. Only **visibility** is
 * re-derived on load, because visibility is what the mode fundamentally *means*
 * — an "audio only" node that renders a player is simply wrong, however it got
 * that way.
 */

export const MEDIA_MODES = ["audio", "video", "both"] as const;

export type MediaMode = (typeof MEDIA_MODES)[number];

/** The trait/prop name. `changeProp`, so it never becomes an HTML attribute. */
export const MEDIA_MODE_PROP = "mediaMode";

/**
 * The default for a node that does not say. `video` rather than `audio`: a
 * component called "video" that ships invisible would be a trap, and the one
 * place audio is the right default — the cover's music node — says so itself.
 */
export const DEFAULT_MEDIA_MODE: MediaMode = "video";

/** Marks a node the mode hides. Tailwind's own utility, so it compiles for free. */
export const MEDIA_HIDDEN_CLASS = "hidden";

export const isMediaMode = (value: unknown): value is MediaMode =>
  MEDIA_MODES.includes(value as MediaMode);

export const toMediaMode = (value: unknown): MediaMode =>
  isMediaMode(value) ? value : DEFAULT_MEDIA_MODE;

/**
 * Which asset kinds the picker should offer for a mode.
 *
 * `both` offers both rather than neither: a node that plays a video *with* its
 * sound is still satisfied by a plain audio file, and refusing one would be a
 * rule with no reason behind it.
 */
export const mediaAssetTypes = (mode: unknown): string[] => {
  switch (toMediaMode(mode)) {
    case "audio":
      return ["audio"];
    case "video":
      return ["video"];
    default:
      return ["audio", "video"];
  }
};

/** True when the mode says the element should not be seen. */
export const isHiddenMode = (mode: unknown): boolean =>
  toMediaMode(mode) === "audio";

type MediaPreset = {
  muted: boolean;
  loop: boolean;
  controls: boolean;
  autoplay: boolean;
};

/**
 * The starting point each mode implies, applied **only** when a designer changes
 * the mode.
 *
 * - `audio` — no chrome to show, and never muted: silence is the one thing this
 *   mode cannot do. `autoplay` is deliberately false; the cover's script starts
 *   it from the guest's tap, which is the only start a browser honours.
 * - `video` — a background loop, so muted (autoplay is refused otherwise) and
 *   without controls.
 * - `both` — a video the guest is meant to watch and hear, so controls on,
 *   muted off, and no autoplay: sound that starts by itself is the thing every
 *   guest closes the tab over.
 *
 * **This table is no longer the only place `muted` is decided.** Because the
 * preset runs only on an explicit mode change and `video` is the *default* mode,
 * a designer who accepted the default and ticked Autoplay by hand never passed
 * through here — and got `autoplay` with no `muted`, which every browser
 * refuses. `__srgMuteForAutoplay` in `grapesjs-plugin.ts` closes that gap by
 * coupling the two props directly. It is not a second copy of the `video` row:
 * that row is a *starting point* for four traits, and the coupling is the one
 * invariant among them that a browser enforces.
 */
export const MEDIA_MODE_PRESET: Record<MediaMode, MediaPreset> = {
  audio: { muted: false, loop: false, controls: false, autoplay: false },
  video: { muted: true, loop: true, controls: false, autoplay: true },
  both: { muted: false, loop: false, controls: true, autoplay: false },
};

/** Trait options, in the order they should read in the panel. */
export const MEDIA_MODE_OPTIONS = [
  { id: "audio", name: "Audio only" },
  { id: "video", name: "Video (muted loop)" },
  { id: "both", name: "Video with sound" },
] as const;
