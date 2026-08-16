import type { Media, MediaThumbnail } from "@/components/providers/payload-types";

/** Anything the panel shows a picture for. */
type Previewable = {
  coverAsset?: unknown;
  thumbnailAsset?: unknown;
};

/**
 * A populated upload relationship's path, or null.
 *
 * An unpopulated relationship is a bare id, which carries no URL — so a caller
 * that gets null here may still be holding a real image, and must query with
 * enough `depth` to see it.
 */
export const mediaPath = (asset: unknown): string | null => {
  if (!asset || typeof asset !== "object") return null;
  const media = asset as Partial<Media & MediaThumbnail>;
  return media.thumbnailURL ?? media.url ?? null;
};

/**
 * The picture that stands for a block, template, pack or invitation — cover
 * first, canvas snapshot second.
 *
 * The order is the point. `coverAsset` is something a person chose and uploaded;
 * `thumbnailAsset` is a screenshot the editor takes on every save. Ranking the
 * snapshot first — which every one of these call sites used to do — meant that
 * choosing a cover changed nothing visible, so the field may as well not have
 * existed.
 *
 * The API decides this same question for public surfaces in
 * `apps/api/src/marketplace/projection.ts`; the two must not disagree.
 *
 * Returns a **relative** path. Panel pages prefix `useOrigin()` because they may
 * be talking to an API on another host; public pages do not have to, since
 * `proxy.ts` rewrites `/api/*` same-origin.
 */
export const previewPathOf = (record: Previewable | null | undefined): string | null => {
  if (!record) return null;
  return mediaPath(record.coverAsset) ?? mediaPath(record.thumbnailAsset);
};

/** `previewPathOf` with an origin prefixed, for panel pages. */
export const previewUrlOf = (
  record: Previewable | null | undefined,
  origin: string,
): string | null => {
  const path = previewPathOf(record);
  return path ? `${origin}${path}` : null;
};
