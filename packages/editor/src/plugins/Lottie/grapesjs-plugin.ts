import type { Component, ComponentDefinition, Plugin } from "grapesjs";
import { BLOCK_CATEGORY_BASIC } from "../../blocks/categories";
import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks/lock";
import { EMPTY_OK_ATTR } from "../EmptyState/rules";
import {
  clampLottieOpts,
  encodeLottieOpts,
  LOTTIE_ATTR,
  LOTTIE_DEFAULTS,
  LOTTIE_MOUNT_ATTR,
  LOTTIE_OPTS_ATTR,
  LOTTIE_POSTER_ATTR,
  LOTTIE_RATIO_VAR,
  LOTTIE_SRC_ATTR,
  LOTTIE_STATE_ATTR,
  type LottieFit,
  type LottieTrigger,
} from "../../lottie/vocabulary";

/**
 * The Lottie block — a designed vector animation, dropped into an invitation.
 *
 * ## What is here and what is not
 *
 * This registers the component type, its traits and its Blocks-panel tile. It
 * knows nothing about *playing* anything: the published page is driven by the
 * page-level runtime in `../../lottie/runtime.ts`, collected from the rendered
 * markup by `collectLottieAssets`. The split is the same one animation and the
 * loading screen use, and it exists because GrapesJS emits component `script`s
 * once per type at the **end** of the document — so every instance would have to
 * fetch the shared player independently.
 *
 * ## The poster is the point
 *
 * A published page is injected with `dangerouslySetInnerHTML` and a Lottie needs
 * a 60 KB third-party player over the network. ADR 0015's rule — nothing may be
 * hidden by something that can fail — is honoured the way ADR 0018 honours it for
 * the loading screen: the still frame is **ordinary markup** and the script only
 * ever replaces it. Every failure path is a static illustration, never a hole.
 *
 * The poster is captured in the browser when the asset is uploaded, so a curated
 * animation has one from birth — the same arrangement as a block's snapshot in
 * `save-block-dialog.tsx`.
 *
 * ## `SRG_GROUP_PROP` and `lockDefinitions`
 *
 * Both apply. The block is one row in Layers and one thing to drag, and its two
 * children — a poster and an empty mount — are plumbing, not a container the
 * designer fills. That is the distinction `Columns/grapesjs-plugin.ts` draws when
 * it declines both.
 *
 * ## Why the aspect ratio is a component *style*
 *
 * Writing it here, at this instance's id, puts it in the project's own CSS: the
 * box is reserved with no JavaScript and no poster, and a designer's Style
 * Manager sizing still wins because it lands on the same rule. Emitting it from
 * `lottie-css.ts` instead would have been one shared rule, after the project's,
 * beating every designer edit at once.
 */

export const LOTTIE_TYPE = "srg-comp-lottie-1";

/** Opens the asset library, filtered to animations. Bound to a `button` trait. */
export const LOTTIE_PICK_COMMAND = "lottie:pick";

/**
 * A fresh child pair. **A function, not a shared constant** — GrapesJS mutates
 * definitions as it builds from them — and definition objects, never an HTML
 * string, because this is instantiated headlessly where there is no `DOMParser`.
 *
 * Both are `selectable: false`, which is a departure from `lockDefinitions` —
 * that helper deliberately leaves `selectable` alone, because on every other
 * block "clicking internals is the point". Here there is nothing inside to
 * click: the poster's source comes from the chosen asset and the mount is filled
 * by the player. Leaving them selectable meant the mount — `position: absolute;
 * inset: 0`, so it covers the entire block — swallowed every click, and a
 * designer selecting the animation got an empty div with no traits instead of
 * the block's own settings.
 */
const childDefinitions = (): ComponentDefinition[] => [
  {
    /**
     * Deliberately a bare `img` tag rather than `type: "image"`. The core image
     * type substitutes a placeholder `data:` URI when it has no `src`, which
     * would publish a grey icon on any block whose asset has no poster; it also
     * opens the asset picker on double-click, which here would let a designer
     * replace the still with something that is not a frame of the animation.
     *
     * With no `src` attribute at all a browser renders nothing — which is the
     * correct "no poster" appearance, and why `__srgSyncPoster` removes the
     * attribute rather than blanking it.
     *
     * That is also why it opts out of the empty-media placeholder: the
     * `img:not([src])` rule would give a poster-less block a 64px dashed grey
     * box, clipped under the block's own `overflow: hidden`. Layering the
     * affordance sheet cannot fix this one, because `[data-srg-lottie-poster]`
     * sets `width`/`height` and so nothing competes with its `min-width`.
     */
    tagName: "img",
    name: "Poster",
    selectable: false,
    attributes: { [LOTTIE_POSTER_ATTR]: "", alt: "", [EMPTY_OK_ATTR]: "" },
  },
  {
    tagName: "div",
    name: "Player",
    droppable: false,
    selectable: false,
    /**
     * Permanently empty by design — the player fills it at runtime — so the
     * empty-block affordance must not draw its hairline and label over it.
     */
    attributes: { [LOTTIE_MOUNT_ATTR]: "", [EMPTY_OK_ATTR]: "" },
  },
];

const TRIGGER_OPTIONS: { id: LottieTrigger; label: string }[] = [
  { id: "view", label: "When scrolled into view" },
  { id: "load", label: "As soon as the page is ready" },
];

const FIT_OPTIONS: { id: LottieFit; label: string }[] = [
  { id: "contain", label: "Fit inside" },
  { id: "cover", label: "Fill and crop" },
];

type LottieModel = Component & {
  __srgSyncOpts(): void;
  __srgSyncSrc(): void;
  __srgSyncPoster(): void;
};

/**
 * Clears an attribute without destroying its neighbours.
 *
 * `removeAttributes` reads the previous attributes through `getAttributes()`,
 * which *evaluates* any `data-variable` resolver on the node and writes the
 * literal back — permanently unbinding it. `skipWatcherUpdates` is the documented
 * way out (ADR 0015's consequences; `LoadingScreen/grapesjs-plugin.ts` hits the
 * same thing).
 */
const dropAttribute = (model: Component, name: string): void => {
  if (model.getAttributes()[name] === undefined) return;
  model.removeAttributes([name], { skipWatcherUpdates: true } as never);
};

/**
 * Finds a descendant carrying an attribute, by walking.
 *
 * **Not `Component.find()`.** GrapesJS's own selector matching does not resolve
 * a bare attribute selector like `[data-srg-lottie-poster]` against the model
 * tree — it returns an empty array, silently. That cost the poster its `src` on
 * every block: the markup was correct, the prop was set, and nothing anywhere
 * reported that the two were never joined.
 */
const findByAttribute = (model: Component, name: string): Component | undefined => {
  for (const child of model.components().models) {
    if (name in (child.getAttributes() ?? {})) return child;
    const nested = findByAttribute(child, name);
    if (nested) return nested;
  }
  return undefined;
};

export const GjsPluginLottie: Plugin = (editor) => {
  editor.Components.addType(LOTTIE_TYPE, {
    model: {
      defaults: {
        name: "Animation",
        tagName: "div",
        [SRG_GROUP_PROP]: true,
        droppable: false,
        // `classes`, never `attributes.class`: on a node that also carries
        // attributes, `initClasses` re-sets `attributes` from already-evaluated
        // values and drops any resolver watcher on them, silently turning a
        // binding into a literal. Pinned in `render/attribute-resolver.test.ts`.
        classes: ["srg-lottie", "w-full"],
        src: "",
        poster: "",
        loop: LOTTIE_DEFAULTS.loop,
        speed: LOTTIE_DEFAULTS.speed,
        reverse: LOTTIE_DEFAULTS.reverse,
        trigger: LOTTIE_DEFAULTS.trigger,
        fit: LOTTIE_DEFAULTS.fit,
        attributes: { [LOTTIE_ATTR]: "" },
        components: lockDefinitions(childDefinitions()),
        traits: [
          "name",
          {
            type: "button",
            name: "pick",
            label: "Choose animation",
            command: LOTTIE_PICK_COMMAND,
          },
          { type: "text", name: "src", label: "Animation file", changeProp: true },
          { type: "text", name: "poster", label: "Poster image", changeProp: true },
          { type: "checkbox", name: "loop", label: "Loop", changeProp: true },
          {
            type: "text",
            name: "speed",
            label: "Speed (%)",
            changeProp: true,
            default: LOTTIE_DEFAULTS.speed,
          },
          { type: "checkbox", name: "reverse", label: "Play backwards", changeProp: true },
          {
            type: "select",
            name: "trigger",
            label: "Start",
            changeProp: true,
            options: TRIGGER_OPTIONS,
          },
          { type: "select", name: "fit", label: "Fit", changeProp: true, options: FIT_OPTIONS },
        ],
      },

      init(this: LottieModel) {
        this.on("change:loop change:speed change:reverse change:trigger change:fit", this.__srgSyncOpts);
        this.on("change:src", this.__srgSyncSrc);
        this.on("change:poster", this.__srgSyncPoster);
        /*
         * Re-derive on construction, so three shapes converge on the same
         * markup: a document saved before a default changed, a block pasted from
         * the marketplace, and a one-line `{ type: "srg-comp-lottie-1", src }`
         * from a generator.
         */
        this.__srgSyncOpts();
        this.__srgSyncSrc();
        this.__srgSyncPoster();
      },

      /**
       * Packs the five playback traits into `data-srg-lottie-opts`, and removes
       * the attribute entirely when everything is default — so the common case
       * stores nothing at all.
       */
      __srgSyncOpts(this: LottieModel) {
        const encoded = encodeLottieOpts(
          clampLottieOpts({
            loop: Boolean(this.get("loop")),
            speed: Number(this.get("speed")),
            reverse: Boolean(this.get("reverse")),
            trigger: this.get("trigger") as LottieTrigger,
            fit: this.get("fit") as LottieFit,
          }),
        );

        const current = this.getAttributes()[LOTTIE_OPTS_ATTR];
        if (encoded === (current ?? "")) return;

        if (encoded) this.addAttributes({ [LOTTIE_OPTS_ATTR]: encoded });
        else dropAttribute(this, LOTTIE_OPTS_ATTR);
      },

      __srgSyncSrc(this: LottieModel) {
        const src = String(this.get("src") ?? "").trim();
        if (src) this.addAttributes({ [LOTTIE_SRC_ATTR]: src });
        else dropAttribute(this, LOTTIE_SRC_ATTR);
      },

      /**
       * Mirrors the `poster` prop onto the child `<img>`.
       *
       * Looked up each time rather than held as a reference: children are
       * rebuilt whenever the component is cloned, and a repeat row is a clone.
       */
      __srgSyncPoster(this: LottieModel) {
        const img = findByAttribute(this, LOTTIE_POSTER_ATTR);
        if (!img) return;

        const poster = String(this.get("poster") ?? "").trim();
        if (poster) img.addAttributes({ src: poster });
        else dropAttribute(img, "src");
      },
    },
  });

  /**
   * Picks an animation, and records its proportions.
   *
   * `apps/web` replaces the editor's Asset Manager with the full asset library,
   * so this one call gets a designer the real picker without this package knowing
   * anything about it — the same route `ImageControl` and the background-image
   * style field take.
   *
   * The ratio is read from the file rather than guessed. Without it the block is
   * a `1 / 1` box that jumps to the animation's real shape the moment the player
   * loads, which is a layout shift on every published page carrying one.
   */
  editor.Commands.add(LOTTIE_PICK_COMMAND, {
    run(ed) {
      const target = ed.getSelected();
      if (!target) return;

      ed.AssetManager.open({
        /**
         * The only channel a caller has to say what it accepts. `apps/web`'s
         * drawer reads it and pins the browser to the animation library — a
         * Lottie block handed a `.jpg` renders nothing, with no error anywhere
         * to explain it.
         */
        types: ["animation"],
        select(asset: { getSrc(): string; get(key: string): unknown }, complete: boolean) {
          const src = asset.getSrc();
          target.set("src" as never, src as never);

          const poster = asset.get("posterSrc");
          if (typeof poster === "string" && poster) {
            target.set("poster" as never, poster as never);
          }

          applyRatio(target, src);
          if (complete) ed.AssetManager.close();
        },
      } as never);
    },
  });

  editor.BlockManager.add("srg-lottie-1", {
    category: BLOCK_CATEGORY_BASIC,
    label: "Animation",
    select: true,
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3Z"/><path fill="currentColor" d="M10 8.5v7l6-3.5-6-3.5Z"/></svg>`,
    content: { type: LOTTIE_TYPE },
  });
};

/**
 * Reads the animation's canvas size and stores it as a custom property on the
 * component's own style rule.
 *
 * Fails silently and leaves the fallback `1 / 1` in place: a network hiccup while
 * picking an asset should cost a proportion, not the pick. Browser-only by
 * construction — it is reached from a command, which only ever runs from a click.
 */
const applyRatio = (target: Component, src: string): void => {
  void fetch(src)
    .then((res) => (res.ok ? res.json() : null))
    .then((json: unknown) => {
      if (!json || typeof json !== "object") return;
      const { w, h } = json as { w?: unknown; h?: unknown };
      if (typeof w !== "number" || typeof h !== "number" || !w || !h) return;
      target.addStyle({ [LOTTIE_RATIO_VAR]: `${Math.round((w / h) * 1000) / 1000}` });
    })
    .catch(() => undefined);
};

export { LOTTIE_STATE_ATTR };
