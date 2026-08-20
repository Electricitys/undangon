import type { Component, Editor, Plugin } from "grapesjs";
// The deep module, not `../DataSources`: that barrel reaches the React provider,
// and this one is imported from the editor's plugin set as well as from app code.
import { hasBoundSrc } from "../DataSources/grapesjs-plugin";

/** Re-exported so a UI can tell "bound" apart from "cannot take a file at all". */
export { hasBoundSrc };
import { MEDIA_MODE_PROP, mediaAssetTypes } from "./media-vocabulary";

/**
 * **Choose a file** — the one asset picker every `src` in the editor goes
 * through.
 *
 * ## What it replaces
 *
 * There were two ways to point a component at an uploaded file and neither
 * covered the case people actually hit. Double-clicking an image on the canvas
 * opened the picker; the asset sidebar's click-to-apply worked, but only for
 * components passing `is("image")`. Everything else — the cover's background
 * music above all — had no route at all, while `asset-provider.tsx` told the
 * user in a toast to select that exact layer and click a file, which was a
 * no-op. This is that route.
 *
 * ## How it is reached
 *
 * Two surfaces, one command:
 *
 * - a `{ type: "button", command: MEDIA_PICK_COMMAND }` trait, which is the
 *   shape `Lottie/grapesjs-plugin.ts` established and `TraitPropertyField`
 *   already dispatches;
 * - the small picker button `TraitPropertyField` renders beside the data-binding
 *   button for any trait flagged `canPickAsset`.
 *
 * ## Why the types are asked of the component
 *
 * A picker that offers the whole library for every field is a picker that lets a
 * designer point a background-music node at a JPEG. The component knows what it
 * can play — an image takes images, a self-hosted media node takes whatever its
 * `mediaMode` says — so the question is asked there rather than answered by
 * whoever wired the button.
 *
 * ## Editor-only
 *
 * A picker has nothing to do in a headless render. `PluginVideoEmbed` beside it
 * runs in all three environments because the `src` it repairs has to be right on
 * a published page; this one is `["editor"]`, the same split as
 * `PluginScrollSnapPreview`.
 */

export const MEDIA_PICK_COMMAND = "media:pick";

/**
 * The asset kinds a component can accept, or `undefined` for "no opinion" —
 * which the drawer reads as the whole library.
 */
export const assetTypesFor = (component: Component): string[] | undefined => {
  // A bound `src` is not a slot for a file. Picking one would `set` a plain
  // string over the resolver and unbind the component with no warning — the
  // same write `DataSources`' `onActive` override refuses on double-click.
  if (hasBoundSrc(component)) return undefined;

  const type = component.get("type");
  if (type === "image") return ["image"];
  if (type === "video" && component.get("provider") === "so") {
    return mediaAssetTypes(component.get(MEDIA_MODE_PROP));
  }
  return undefined;
};

/**
 * Point a component at a file.
 *
 * `image` writes the model prop rather than the attribute, because that is what
 * `DataSources/grapesjs-plugin.ts` made authoritative when it took over
 * `updateSrc` — writing the attribute instead would be shadowed on render and
 * lost on reload. A self-hosted `video` also holds `src` as a prop (core
 * declares it `changeProp: true` in `getSourceTraits`), so the two agree.
 */
export const applyAssetSrc = (component: Component, src: string): void => {
  component.set("src", src as never);
};

type AssetLike = { getSrc?: () => string; get?: (key: string) => unknown };

export const GjsPluginMediaPicker: Plugin = (editor: Editor) => {
  editor.Commands.add(MEDIA_PICK_COMMAND, {
    run(ed: Editor) {
      const target = ed.getSelected();
      if (!target) return;

      ed.AssetManager.open({
        types: assetTypesFor(target),
        select(asset: AssetLike, complete: boolean) {
          const src =
            asset.getSrc?.() ??
            (typeof asset.get?.("src") === "string"
              ? (asset.get("src") as string)
              : "");
          if (src) applyAssetSrc(target, src);
          if (complete) ed.AssetManager.close();
        },
      } as never);
    },
  });
};
