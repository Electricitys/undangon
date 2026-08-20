import { AssetsProvider, type AssetsResultProps } from "@grapesjs/react";
import type { Asset } from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { FC, useMemo } from "react";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";
import { toGjsAsset } from "@/components/asset-library/to-gjs-asset";
import type { MediaKind } from "@/components/asset-library/types";

/**
 * The GrapesJS asset `type` a caller asks for, mapped onto the `media.kind`s
 * that satisfy it.
 *
 * The two vocabularies are deliberately different sizes: `kind` is a *library*
 * taxonomy a person browses by ("Icons", "Backgrounds"), while `type` is what a
 * component can play. Six kinds are all just "an image" to an `<img>`.
 */
const KINDS_BY_ASSET_TYPE: Record<string, MediaKind[]> = {
  image: ["photo", "illustration", "icon", "shape", "sticker", "background"],
  audio: ["audio"],
  video: ["video"],
  animation: ["animation"],
};

type AssetManagerDrawerProps = Pick<AssetsResultProps, "close" | "select" | "types">;

const AssetManagerDrawerContent: FC<AssetManagerDrawerProps> = ({ close, select, types }) => {
  /**
   * `types` is whatever the opener passed to `AssetManager.open({ types })`, and
   * it is the only channel a caller has to say what it can accept.
   *
   * **`animation` is still special, and only it pins the tab.** A Lottie is
   * platform-scope only, so a picker asking for one has nothing to show on
   * *Uploads* or *Team* — pinning to *Library* is the honest view rather than an
   * extra opinion. Everything else is a customer's own file and lives on the
   * other two tabs, so it narrows the kinds and leaves the tabs alone. That
   * separation is what makes an audio or video picker possible at all; before
   * it, narrowing and pinning were the same flag.
   *
   * `["image"]` **is** honoured now, which it deliberately was not before. The
   * old argument — that narrowing images changed behaviour nobody asked to
   * change — held only while every row in the library was an image. Now that
   * audio and video rows exist, an unnarrowed image picker is the defect
   * `to-gjs-asset.ts` warned about: a `.webm` offered to the CSS
   * background-image field.
   *
   * A caller that passes no `types` at all still sees everything, because it has
   * said nothing about what it wants.
   */
  const lockKind = types?.includes("animation") ? ("animation" as const) : null;

  const allowedKinds = useMemo<MediaKind[] | null>(() => {
    if (!types?.length || lockKind) return null;

    const kinds = types.flatMap((type) => KINDS_BY_ASSET_TYPE[type] ?? []);
    return kinds.length ? kinds : null;
  }, [types, lockKind]);

  /**
   * Hand the pick back to whoever *opened* the asset manager.
   *
   * Every entry point supplies its own `select` through `Assets.open({ select })`
   * — the image component on double-click, the Style Manager's background-image
   * field, the data-source image field. GrapesJS routes all of them through this
   * one callback, so the dialog must not decide for itself what a selection
   * means. (It used to: this prop was shadowed by a hook that always set `src`
   * on whatever component happened to be selected, so none of those callbacks
   * ever fired.)
   */
  const handleSelect = (media: Media) => {
    // The signature says `Asset`, but the implementation is
    // `select(asset) { bhv.select(am.add(asset)) }` — it takes asset *props* and
    // returns the model. Passing a real Asset here would be the wrong thing.
    select(toGjsAsset(media) as unknown as Asset, true);
    close();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{lockKind ? "Animations" : "Assets"}</DialogTitle>
        <DialogDescription>
          {lockKind
            ? "Lottie animations from the platform library."
            : allowedKinds
              ? // Says why the list is shorter than usual. A picker that quietly
                // hides most of somebody's library reads as a broken library.
                // Phrased from the requested `types`, not the expanded kinds —
                // "images" is the useful word, not all six kinds that are one.
                `Showing ${types!.join(" and ")} — what this layer can use.`
              : "Your uploads, your team's shared files, and the platform library."}
        </DialogDescription>
      </DialogHeader>

      <AssetBrowser
        columns={4}
        variant="card"
        onSelect={handleSelect}
        lockKind={lockKind}
        allowedKinds={allowedKinds}
        gridClassName="h-[60vh]"
      />

      <DialogFooter>
        <Button variant="outline" onClick={close}>
          Close
        </Button>
      </DialogFooter>
    </>
  );
};

export const AssetManagerDrawer = () => {
  return (
    <AssetsProvider>
      {({ open, close, select, types }) => (
        <Dialog open={open} onOpenChange={(value) => !value && close()}>
          <DialogContent className="sm:max-w-3xl p-3" showCloseButton={false}>
            <AssetManagerDrawerContent close={close} select={select} types={types} />
          </DialogContent>
        </Dialog>
      )}
    </AssetsProvider>
  );
};
