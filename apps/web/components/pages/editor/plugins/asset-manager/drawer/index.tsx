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
import { FC } from "react";
import type { Media } from "@/components/providers/payload-types";
import { AssetBrowser } from "@/components/asset-library/asset-browser";
import { toGjsAsset } from "@/components/asset-library/to-gjs-asset";

type AssetManagerDrawerProps = Pick<AssetsResultProps, "close" | "select" | "types">;

const AssetManagerDrawerContent: FC<AssetManagerDrawerProps> = ({ close, select, types }) => {
  /**
   * `types` is whatever the opener passed to `AssetManager.open({ types })`, and
   * it is the only channel a caller has to say what it can accept.
   *
   * Only `animation` is honoured. The other openers pass `["image"]` or nothing
   * and have always been shown the whole library — narrowing them now would
   * change behaviour nobody asked to change. An animation picker is different in
   * kind: a Lottie block handed a `.jpg` produces a block that renders nothing,
   * with no error anywhere to explain it.
   */
  const lockKind = types?.includes("animation") ? ("animation" as const) : null;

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
            : "Your uploads, your team's shared files, and the platform library."}
        </DialogDescription>
      </DialogHeader>

      <AssetBrowser
        columns={4}
        variant="card"
        onSelect={handleSelect}
        lockKind={lockKind}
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
