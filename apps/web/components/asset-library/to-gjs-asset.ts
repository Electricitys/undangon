import type { Media } from "@/components/providers/payload-types";

export type GjsAssetInput = {
  src: string;
  name?: string;
  type?: string;
  mimeType?: string;
  /** Kept so a selected asset can be traced back to its Payload row. */
  assetId?: number;
  /**
   * An animation's still frame. Only ever set on `type: "animation"`, and read
   * by the Lottie block's picker command so choosing a file also brings its
   * poster — the element that makes the block safe when the player does not
   * load. Nothing else looks at it.
   */
  posterSrc?: string;
};

const posterUrl = (media: Media): string | undefined => {
  const poster = media.posterAsset;
  if (!poster || typeof poster === "number") return undefined;
  return poster.url ?? undefined;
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
  /**
   * Four cases, and the `image` default is still a default rather than a
   * deduction — it is correct only because `media.upload.mimeTypes` admits
   * nothing else.
   *
   * `video` is the case this comment used to anticipate and disclaim: a video
   * row *would* have been typed `image` here and shown up in the CSS
   * background-image picker. It can exist now (capped at 10 MB — see ADR 0025),
   * so it is named, and the thumbnail fallback in `asset-grid.tsx` — the other
   * place that comment pointed at — is handled too.
   *
   * `animation` keys off `kind` rather than `mimeType` because
   * `application/json` says nothing about what the JSON is, whereas
   * `kind: 'animation'` is set server-side by `deriveAnimationKind` from the
   * mime type the parser pinned.
   *
   * **Embedded** video does not go through here at all; it is a `video`
   * component with a provider URL, never a `media` row. A row here is the
   * self-hosted kind, which the same component plays with `provider: "so"`.
   */
  type:
    media.kind === "animation"
      ? "animation"
      : media.mimeType?.startsWith("audio/")
        ? "audio"
        : media.mimeType?.startsWith("video/")
          ? "video"
          : "image",
  mimeType: media.mimeType ?? undefined,
  assetId: media.id,
  posterSrc: media.kind === "animation" ? posterUrl(media) : undefined,
});
