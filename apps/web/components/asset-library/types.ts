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
};

export const ASSET_KINDS = Object.keys(ASSET_KIND_LABELS) as MediaKind[];

/** Mime types `media` accepts, mirrored from the collection's `upload.mimeTypes`. */
export const ASSET_ACCEPT = {
  "image/*": [],
  "audio/*": [],
};
