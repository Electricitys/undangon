import type { Media } from "@/components/providers/payload-types";

/**
 * Derived from the generated collection type rather than re-declared, so the
 * server enums in `apps/api/src/collections/Media/kinds.ts` stay the only source
 * of truth.
 */
export type MediaKind = NonNullable<Media["kind"]>;
export type MediaScope = NonNullable<Media["scope"]>;

/**
 * Which slice of the asset library a surface is showing.
 *
 * These are *views*, not a stored field — they map onto `team` + `scope` in the
 * query (see `use-asset-library`), which is why "private" and "shared" don't
 * exist as data:
 *
 * - `uploads` — the signed-in user's personal team → private to them
 * - `team`    — the active shared team → visible to every member
 * - `library` — `scope: 'platform'` → curated by admins, readable by everyone
 */
export type AssetTab = "uploads" | "team" | "library";

export const ASSET_TAB_LABELS: Record<AssetTab, string> = {
  uploads: "Uploads",
  team: "Team",
  library: "Library",
};

/**
 * Display labels for `media.kind`. Hand-mirrored from the canonical enum in
 * `apps/api/src/collections/Media/kinds.ts` — the same pattern `ROLE_OPTIONS`
 * uses for `users.roles`. The `Record<MediaKind, string>` annotation is what
 * keeps the two in step: adding a kind server-side fails this file to compile.
 */
export const ASSET_KIND_LABELS: Record<MediaKind, string> = {
  photo: "Photos",
  illustration: "Illustrations",
  icon: "Icons",
  shape: "Shapes",
  sticker: "Stickers",
  background: "Backgrounds",
  audio: "Audio",
  video: "Video",
  animation: "Animations",
};

export const ASSET_KINDS = Object.keys(ASSET_KIND_LABELS) as MediaKind[];

/**
 * Extensions that mean "Lottie animation".
 *
 * `.lottie` is a ZIP; `.json` is the plain document. Both are unpacked and
 * validated into one canonical `application/json` by `normalizeLottieUpload`
 * before Payload's own mime check ever sees them — which is why the dropzone
 * matches on the extension rather than on a mime type the browser reports
 * inconsistently (a `.lottie` arrives as `application/zip`, `application/octet-stream`
 * or `""` depending on the OS).
 */
export const ASSET_ANIMATION_EXTENSIONS = [".lottie", ".json"] as const;

/** Whether a dropped file should take the animation path through `upload()`. */
export const isAnimationFile = (file: File): boolean => {
  const name = file.name.toLowerCase();
  return ASSET_ANIMATION_EXTENSIONS.some((ext) => name.endsWith(ext));
};

/**
 * What the dropzone accepts, mirrored from the collection's `upload.mimeTypes`.
 *
 * The animation entry keys off `application/json` but lists both extensions,
 * because react-dropzone matches an entry when *either* the reported mime type
 * or the extension lines up — and a `.lottie` reports whatever the OS feels like.
 */
export const ASSET_ACCEPT = {
  "image/*": [],
  "audio/*": [],
  "video/*": [],
  "application/json": [...ASSET_ANIMATION_EXTENSIONS],
};

/**
 * The video upload ceiling, mirrored from `VIDEO_MAX_BYTES` in
 * `apps/api/src/collections/Media/kinds.ts`.
 *
 * Checked in the browser purely so the user hears about it before spending the
 * upload; the server refuses independently in `enforceVideoSizeLimit`, which is
 * the check that actually holds — this collection is also reachable with an API
 * key that never loads this file.
 */
export const VIDEO_MAX_BYTES = 10 * 1024 * 1024;

/** Whether a dropped file is a video the server would refuse outright. */
export const isOversizedVideo = (file: File): boolean =>
  file.type.startsWith("video/") && file.size > VIDEO_MAX_BYTES;
