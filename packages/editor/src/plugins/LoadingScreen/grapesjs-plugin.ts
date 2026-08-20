import type { Component, ComponentDefinition, Plugin } from "grapesjs";
import { BLOCK_CATEGORY_SECTIONS } from "../../blocks/categories";
import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks/lock";
import {
  clampLoaderOpts,
  decodeLoaderOpts,
  DIALOG_CLASS,
  DIALOG_OPEN_ATTR,
  encodeLoaderOpts,
  LOADER_ATTR,
  LOADER_DEFAULTS,
  LOADER_OPTS_ATTR,
} from "../../loader/vocabulary";

/**
 * The loading screen: an opaque overlay that covers the invitation until it is
 * ready to be read.
 *
 * ## The safety design, in one paragraph
 *
 * The overlay is **ordinary markup that paints because it exists** — nothing
 * hides the page with a script. `loader/loader-css.ts` reveals it on a CSS timer
 * that needs no JavaScript at all, and `loader/runtime.ts` only ever makes that
 * reveal happen *sooner*. So a blocked, failed or disabled script degrades to a
 * splash that lasts longer than intended, never to a blank invitation. That is
 * the same property ADR 0015 protects for animation, arrived at from the
 * opposite direction — see the table in `loader-css.ts`.
 *
 * ## Why it is not a component `script`
 *
 * GrapesJS emits component scripts as a single `<script>` **after** all the
 * markup (`jsInHtml` defaults true). A loading screen placed anywhere but first
 * would therefore paint every section above it before the overlay existed — a
 * guaranteed flash of the content it is there to hide, worst on exactly the slow
 * mobile connection this product is opened on. It rides the pre-markup channel
 * in `render-public-project.tsx` instead, beside animation and for the same
 * reason.
 *
 * ## It is a `.srg-dialog`, and that is load-bearing
 *
 * The animation runtime already gates every `load` trigger behind
 * `.srg-dialog[data-open="true"]` and watches `data-open` subtree-wide. Carrying
 * that class and attribute means entrances do not burn unseen behind the splash
 * and are released the moment it lifts — with **no change to the serialized
 * animation runtime**. See `loader/vocabulary.ts`.
 *
 * One consequence worth knowing: on a page that has a loading screen but no
 * cover block, a `cover`-triggered animation now waits for the *splash* to lift
 * rather than firing immediately. It still fires, and the ordering is arguably
 * more correct; it is simply not obvious from the trait's name.
 *
 * ## `SRG_GROUP_PROP` and `lockDefinitions`, unlike the layout primitives
 *
 * Both apply here, because this is a **section**, not a primitive. It is one
 * thing in Layers, it is dropped and moved as one thing, and its internals are a
 * designed arrangement rather than a container the designer fills — which is the
 * distinction `Columns/grapesjs-plugin.ts:49-65` draws when it declines both.
 * The inner slot stays editable so the splash can be designed; the structure
 * around it does not need to be taken apart.
 */

export const LOADER_TYPE = "srg-comp-loader-1";

/**
 * A fresh inner slot. **A function, not a shared constant** — GrapesJS mutates
 * definitions as it builds from them — and definition objects, never an HTML
 * string, because this is instantiated headlessly where there is no `DOMParser`.
 */
const slotDefinition = (): ComponentDefinition => ({
  tagName: "div",
  name: "Splash content",
  droppable: true,
  attributes: { class: ["flex", "flex-col", "items-center", "gap-3"] },
  components: [
    {
      tagName: "p",
      type: "text",
      attributes: {
        class: ["text-sm", "tracking-[0.3em]", "uppercase", "opacity-70"],
      },
      components: [{ type: "textnode", content: "Sedang memuat" }],
    },
  ],
});

/**
 * Traits write to the **options attribute**, not to model props.
 *
 * The opposite of the ScrollSnap traits, and deliberately: nothing here derives
 * a class, and the values have to be readable by a runtime that only ever sees
 * serialized markup. `changeProp: true` is still required — without it GrapesJS
 * would write `min="800"` as a literal HTML attribute — but the handler below
 * re-encodes the three of them into one attribute rather than deriving anything.
 */
const numberTrait = (name: keyof typeof LOADER_DEFAULTS, label: string) => ({
  type: "text",
  name,
  label,
  changeProp: true,
  default: LOADER_DEFAULTS[name],
});

type LoaderModel = Component & {
  __srgSyncOpts(): void;
};

export const GjsPluginLoadingScreen: Plugin = (editor) => {
  editor.Components.addType(LOADER_TYPE, {
    model: {
      defaults: {
        name: "Loading screen",
        tagName: "section",
        [SRG_GROUP_PROP]: true,
        // Only the slot accepts content; the overlay itself is a frame.
        droppable: false,
        resizable: false,
        min: LOADER_DEFAULTS.min,
        fade: LOADER_DEFAULTS.fade,
        timeout: LOADER_DEFAULTS.timeout,
        attributes: {
          [LOADER_ATTR]: "",
          /**
           * `true` in the saved document, because "loading" is the state a
           * published page starts in. The runtime writes `false` on dismissal;
           * nothing writes it back, and nothing needs to — a reload starts from
           * the markup again.
           */
          [DIALOG_OPEN_ATTR]: "true",
          class: [
            DIALOG_CLASS,
            "srg-loader",
            "bg-white",
            "text-neutral-900",
            "flex",
            "items-center",
            "justify-center",
          ],
        },
        components: lockDefinitions([slotDefinition()]),
        traits: [
          "name",
          /**
           * The canvas switch, and the **only** thing that decides whether the
           * splash is pinned over the frame while it is being designed. Named
           * and shaped after the cover's `forceOpen` because it answers the same
           * question — "show me this overlay as an overlay" — and a designer who
           * has met one should not have to learn the other.
           *
           * It reaches the canvas through `preview-plugin.ts`, which stamps an
           * attribute straight onto the DOM element. It is **not** a component
           * `script`: GrapesJS emits those as one trailing `<script>` on the
           * published page, and routing around that channel is the whole design
           * of this block (ADR 0018).
           *
           * Default `false`, so every document saved before this existed opens
           * exactly as it did — and `avoidDefaults` means it serializes nothing
           * until somebody switches it on.
           */
          {
            type: "checkbox",
            name: "previewOverlay",
            label: "Preview: pin overlay on canvas",
            changeProp: true,
            default: false,
          },
          numberTrait("min", "Minimum shown (ms)"),
          numberTrait("fade", "Fade out (ms)"),
          numberTrait("timeout", "Give up after (ms)"),
        ],
      },

      init(this: LoaderModel) {
        this.on("change:min change:fade change:timeout", this.__srgSyncOpts);
        // Re-derive on construction: a document saved before a bound changed,
        // or a one-line `{ type: "srg-comp-loader-1", timeout: 99999 }` from a
        // generator, both converge here.
        this.__srgSyncOpts();
      },

      /**
       * Writes the three traits into `data-srg-loader-opts`, and removes the
       * attribute entirely when everything is default — so the common case
       * stores nothing at all.
       */
      __srgSyncOpts(this: LoaderModel) {
        const encoded = encodeLoaderOpts(
          clampLoaderOpts({
            min: Number(this.get("min")),
            fade: Number(this.get("fade")),
            timeout: Number(this.get("timeout")),
          }),
        );

        const current = this.getAttributes()[LOADER_OPTS_ATTR];
        if (encoded === (current ?? "")) return;

        if (encoded) {
          this.addAttributes({ [LOADER_OPTS_ATTR]: encoded });
        } else if (current !== undefined) {
          /**
           * `skipWatcherUpdates` for the reason `writeAnimation` documents in
           * `animation/vocabulary.ts`: a plain `removeAttributes` re-runs the
           * attribute watchers and destroys sibling `data-variable` resolvers on
           * the same node.
           */
          this.removeAttributes([LOADER_OPTS_ATTR], {
            skipWatcherUpdates: true,
          } as never);
        }
      },
    },
  });

  editor.BlockManager.add("srg-loading-screen-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    label: "Loading screen",
    select: true,
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9h-1.5A7.5 7.5 0 1 1 12 4.5V3Z"/><circle cx="12" cy="12" r="2.25" fill="currentColor" opacity=".45"/></svg>`,
    content: { type: LOADER_TYPE },
  });
};

/** Re-exported so a caller can read a saved overlay's settings without decoding by hand. */
export { decodeLoaderOpts };
