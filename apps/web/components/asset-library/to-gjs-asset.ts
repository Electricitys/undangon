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
 * (`StyleManager/fields/field-file.tsx`, `DataSources/.../image-field.tsx`).
 * Passing a raw `Media` instead is what used to break them: it has no `getSrc`.
 */
export const toGjsAsset = (media: Media): GjsAssetInput => ({
  src: media.url ?? "",
  name: media.alt || media.filename || undefined,
  type: media.mimeType?.startsWith("audio/") ? "audio" : "image",
  mimeType: media.mimeType ?? undefined,
  assetId: media.id,
});
