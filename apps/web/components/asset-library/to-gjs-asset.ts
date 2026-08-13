import type { Media } from "@/components/providers/payload-types";

export type GjsAssetInput = {
  src: string;
  name?: string;
  type?: string;
  mimeType?: string;
  /** Kept so a selected asset can be traced back to its Payload row. */
  assetId?: number;
};

/**
 * Adapts a Payload `Media` row into the plain object GrapesJS's asset manager
 * expects.
 *
 * This is deliberately *not* a GrapesJS `Asset` model. `AssetManager.select()`
 * runs the value through `am.add()` first and hands the resulting model to the
 * caller — which is why the callers can safely do `asset.getSrc()`
 * (`StyleManager/fields/field-file.tsx`, `DataSources/.../controls.tsx`'s `ImageControl`).
 * Passing a raw `Media` instead is what used to break them: it has no `getSrc`.
 */
export const toGjsAsset = (media: Media): GjsAssetInput => ({
  src: media.url ?? "",
  name: media.alt || media.filename || undefined,
  // Audio or image, with no third case — which is correct only because
  // `media.upload.mimeTypes` is `['image/*','audio/*']`. **A video row would be
  // typed `image` here**, and would then show up in the CSS background-image
  // picker. Left as-is deliberately: no such row can exist today, so a fix would
  // be untestable code guarding an impossible state. If video upload is ever
  // added (see `docs/ROADMAP.md` — "Self-hosted video"), this line and the
  // thumbnail fallback in `asset-grid.tsx` are the two places that must change
  // first. Embedded video does not go through here at all; it is a `video`
  // component with a provider URL, never a `media` row.
  type: media.mimeType?.startsWith("audio/") ? "audio" : "image",
  mimeType: media.mimeType ?? undefined,
  assetId: media.id,
});
