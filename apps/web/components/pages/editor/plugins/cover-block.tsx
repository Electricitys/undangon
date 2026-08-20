import type { Component, Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "@repo/editor/blocks";
// Not string literals: `.srg-dialog` + `data-open` is the contract the animation
// and Lottie runtimes gate on and the loading screen shares, and
// `lottie/vocabulary.ts` says outright not to add a third copy of them. This file
// was the third copy.
import { DIALOG_CLASS, DIALOG_OPEN_ATTR } from "@repo/editor/loader";
// The layer this sits on, beside the loading screen's and the gallery
// lightbox's. Three overlays, one order, argued in one place.
import { COVER_Z_CLASS } from "@repo/editor/overlay";

/**
 * A text node bound to a data source, in definition form.
 *
 * Two GrapesJS constraints are load-bearing and are the reason this is a helper
 * rather than an inline object (see `docs/features/content-fields.md`): a bound
 * text component must have **no children** — `__innerHTML` returns `content` only
 * when the component is childless, so a stray textnode makes the binding
 * invisible — and it must be `editable: false`, because the RTE's
 * `set('content', '')` after a double-click permanently drops the resolver.
 */
const bound = (path: string, extra: Record<string, unknown> = {}) => ({
  type: "text",
  editable: false,
  content: { type: "data-variable", path, defaultValue: "" },
  ...extra,
});

const text = (
  tagName: string,
  content: string,
  extra: Record<string, unknown> = {},
) => ({
  tagName,
  type: "text",
  components: [{ type: "textnode", content }],
  ...extra,
});

/**
 * The cover screen: the full-bleed panel an Indonesian digital invitation opens
 * with, addressed to the guest, with a button that reveals the invitation.
 *
 * ## What changed, and why it was broken
 *
 * 1. **The markup was an HTML string.** GrapesJS parses a string `components`
 *    lazily through `ParserHtml` → `DOMParser`, which does not exist in Node — so
 *    the block rendered fine in the editor and would have **500'd the published
 *    page**, but only once somebody actually placed it, because nothing parses a
 *    type that is never instantiated. It is component definitions now, like the
 *    RSVP block.
 * 2. **The canvas ran the production runtime, and `forceOpen` never worked.**
 *    The script had no `env === "editor"` branch — alone among the interactive
 *    blocks — so with `initialValue` defaulting to true the cover pinned itself
 *    `fixed inset-0 z-50` over the whole frame, re-asserted that on every
 *    `rerender`, and bound `click`/`keydown` on the canvas document. Designers
 *    reached for the Layers eye toggle, which writes a **persisted, publishing**
 *    `display: none`. The escape hatch existed and was unreachable: `env`
 *    defaulted to `"production"` when no `[data-env]` was present, which is
 *    exactly the canvas, so `allowForceOpen` was always false. Both are fixed,
 *    and the two surfaces are now separate — `forceOpen` owns the canvas,
 *    `initialValue` owns the published page.
 * 3. **The published cover faded in over the invitation.** `data-open` shipped
 *    `"false"` and the script flipped it on load, but GrapesJS emits component
 *    scripts as one `<script>` *after* all the markup — so the guest saw the page
 *    first. `__srgSyncOpen` puts the state in the markup instead, and a
 *    `<noscript>` reveal in `render-public-project.tsx` keeps a shipped-open cover
 *    from trapping a guest whose JavaScript never runs.
 * 4. **It was not addressed to anyone.** The cover is where "Kepada Yth. …"
 *    belongs, and the guest data source now exists — so the greeting ships bound
 *    to `guest.values.greeting` out of the box. On the canvas that resolves to
 *    the sample guest; on a plain link with no `?to=` it resolves to empty rather
 *    than to a literal, which is the documented rule for every binding.
 */
export const GjsPluginCoverBlock: Plugin = (editor) => {
  const category = BLOCK_CATEGORY_SECTIONS;
  const bm = editor.BlockManager;

  editor.Components.addType("srg-comp-cover-1", {
    model: {
      defaults: {
        name: "Cover",
        [SRG_GROUP_PROP]: true,
        script,
        /**
         * 🚫 Never empty this array and never delete it. GrapesJS branches on it
         * three ways: with the key absent, `getScriptString` takes the deprecated
         * path, strips the `function (props) {` wrapper and leaves `props` a free
         * identifier — a `ReferenceError` that, because `getHtml` emits **one**
         * `<script>` for the whole document, also takes RSVP, countdown, gallery,
         * share and gift down on any page holding a cover. An empty array is
         * truthy, so the export path still calls `script.bind(el)({})`,
         * `props.initialValue` is `undefined`, and the published cover never opens.
         */
        "script-props": ["forceOpen", "initialValue"],
        attributes: {
          class: [
            DIALOG_CLASS,
            "fixed",
            "inset-0",
            COVER_Z_CLASS,
            "flex",
            "items-center",
            "justify-center",
            "data-[open=false]:pointer-events-none",
            "data-[open=false]:opacity-0",
            "data-[open=true]:opacity-100",
            "transition-opacity",
            "duration-300",
            "ease-out",
          ],
          /**
           * `true` in the saved markup, matching the `initialValue` default, and
           * kept in step with it by `__srgSyncOpen` below.
           *
           * It shipped as `"false"` and the script flipped it on load, which was a
           * flash of the whole invitation followed by the cover fading in over it:
           * GrapesJS emits component scripts as one `<script>` **after** all the
           * markup, so the browser painted `data-open="false"` — i.e. `opacity-0`,
           * i.e. the page — before anything ran. Exactly the defect the loading
           * screen is routed around the component-script channel to avoid.
           */
          [DIALOG_OPEN_ATTR]: "true",
        },
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "absolute inset-0" },
            components: [
              /**
               * Background music, and now a **real component** rather than a
               * `tagName: "video"` definition with no `type`.
               *
               * GrapesJS resolves a typeless definition to the *default*
               * component, whose traits are `id` and `title` — so this node had
               * no `src` field at all, and the asset sidebar's click-to-apply
               * was gated on `is("image")` and silently ignored it. Between them
               * that made background music unassignable by any route, while
               * `asset-manager/asset-provider.tsx` refused an audio file dropped
               * on the canvas by telling the user to do exactly this. Typing it
               * `video` with the self-hosted provider gives it core's `src`,
               * `loop` and `volume` traits plus the picker and the `mediaMode`
               * switch from `@repo/editor/plugins/VideoEmbed`.
               *
               * `mediaMode: "audio"` is what keeps it hidden and un-chromed —
               * the mode *is* the visibility — and it is also what narrows the
               * picker to audio files. Switch it to a video mode and the same
               * node becomes a background film without being rebuilt.
               *
               * It ships with **no `src`**. It used to carry a hardcoded
               * `placeholder.guru` URL, so every invitation created from this
               * block pointed its music at a third party's demo endpoint.
               *
               * `media-player` stays: the cover's own script queries
               * `.media-player` to start playback from the guest's tap, which is
               * the only moment a browser will let audio play at all.
               */
              {
                type: "video",
                provider: "so",
                mediaMode: "audio",
                name: "Audio",
                attributes: {
                  "data-gjs-name": "audio",
                  class: "media-player hidden",
                },
              },
              {
                tagName: "div",
                name: "Backdrop",
                attributes: { class: "absolute inset-0 p-4" },
                components: [
                  {
                    tagName: "div",
                    name: "Background",
                    attributes: {
                      class:
                        "relative w-xs h-full mx-auto rounded-xl overflow-hidden",
                    },
                    components: [
                      {
                        type: "image",
                        attributes: {
                          class: "size-full object-cover",
                          src: "https://placehold.co/400x600?text=Cover+Image",
                        },
                      },
                    ],
                  },
                  {
                    tagName: "div",
                    name: "Background overlay",
                    /**
                     * A decorative scrim, not a container — so it must never
                     * accept children, and saying so is also what keeps the
                     * empty-block affordance off it (`EmptyState/rules.ts`
                     * treats an explicit `false` as "not a drop target").
                     *
                     * It stays `selectable`: restyling this overlay's colour and
                     * opacity is the normal reason to reach for it. The `empty`
                     * class it used to carry opted out of a rule deleted in
                     * `22756fc` and had been inert ever since.
                     */
                    droppable: false,
                    attributes: {
                      class: "absolute inset-0 bg-black/70 pointer-events-none",
                    },
                  },
                ],
              },
              {
                tagName: "div",
                name: "Content",
                attributes: {
                  class:
                    "relative w-xs py-4 h-full mx-auto flex flex-col justify-end",
                },
                components: [
                  {
                    tagName: "div",
                    name: "Event",
                    attributes: { class: "text-white p-4" },
                    components: [
                      text("p", "The Wedding of", { attributes: { class: "text-xs" } }),
                      {
                        tagName: "h1",
                        type: "text",
                        attributes: { class: "text-2xl font-semibold" },
                        components: [
                          { type: "textnode", content: "John " },
                          text("span", "&", { attributes: { class: "text-sm block" } }),
                          { type: "textnode", content: " Jane" },
                        ],
                      },
                    ],
                  },
                  {
                    // The half that makes it an *invitation* rather than a poster.
                    // Bound by default so a designer gets the convention for free;
                    // unbinding is one click, inventing it is not.
                    tagName: "div",
                    name: "Addressed to",
                    attributes: { class: "text-white px-4 pb-4" },
                    components: [
                      text("p", "Kepada Yth.", {
                        attributes: { class: "text-xs opacity-80" },
                      }),
                      bound("guest.values.greeting", {
                        tagName: "p",
                        name: "Guest name",
                        attributes: { class: "text-base font-medium" },
                      }),
                    ],
                  },
                  {
                    tagName: "div",
                    name: "Actions",
                    attributes: { class: "p-4" },
                    components: [
                      text("button", "Open Invitation", {
                        name: "Close Button",
                        attributes: {
                          type: "button",
                          class:
                            "srg-dialog-close px-2 py-1 text-sm font-semibold rounded-full min-w-1/2 text-white bg-black",
                        },
                      }),
                    ],
                  },
                ],
              },
            ],
          },
        ]),
        traits: [
          "name",
          /**
           * The editor's own switch, and the **only** thing that decides whether
           * the cover covers the canvas.
           *
           * Still named `forceOpen` rather than something clearer, for the reason
           * `docs/features/rsvp-guests.md` gives: the prop is already stored on
           * every cover in every saved document, and renaming it would silently
           * reset all of them to the default. The label carries the meaning.
           *
           * Default `false`, which is the actual fix. `initialValue` used to drive
           * the canvas too, and it defaults to `true` — so a freshly dropped cover
           * pinned itself over the whole frame and re-asserted that on every
           * re-render. The two surfaces are now completely separate: this one owns
           * the canvas, `initialValue` owns the published page, and neither can
           * reach the other.
           */
          {
            type: "checkbox",
            name: "forceOpen",
            label: "Preview: show cover on canvas",
            changeProp: true,
            default: false,
          },
          {
            type: "checkbox",
            name: "initialValue",
            // Says which surface it governs. It read as an editor control before,
            // and the editor is now the one place it has no effect at all.
            label: "Show cover on load (published)",
            changeProp: true,
            default: true,
          },
        ],
      },

      init(this: CoverModel) {
        this.on("change:initialValue", this.__srgSyncOpen);
        // Re-derive on construction, so a document saved before this existed and a
        // one-line `{ type: "srg-comp-cover-1", initialValue: false }` from a
        // generator or a test fixture both converge here.
        this.__srgSyncOpen();
      },

      /**
       * Mirrors the trait into `data-open`, so the **markup** carries the initial
       * state and no script has to flip it after the page has painted.
       *
       * Safe from the `data-variable` hazard that makes `removeAttributes` risky
       * elsewhere: the guest binding lives on a descendant `<p>`, not on this root,
       * so there is no sibling resolver on this node to destroy.
       */
      __srgSyncOpen(this: CoverModel) {
        const open = this.get("initialValue") === false ? "false" : "true";
        if (this.getAttributes()[DIALOG_OPEN_ATTR] === open) return;
        this.addAttributes({ [DIALOG_OPEN_ATTR]: open });
      },
    },
  });

  bm.add("srg-cover-1", {
    category,
    activate: true,
    select: true,
    label: "Cover",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,

    content: { type: "srg-comp-cover-1" },
  });

  /**
   * There was an `srg-audio-1` block here, and it was a second, worse path to
   * something this plugin already owns.
   *
   * Background audio on an invitation is the hidden `<video class="media-player">`
   * inside the cover above, started by the cover's own script when a guest presses
   * "Buka Undangan" — which is the only moment a browser will let audio play at
   * all. The asset manager already knows this: `asset-provider.tsx` refuses an
   * audio file dropped on the canvas and tells the user to select the cover's audio
   * layer instead. So the block contradicted the guidance the product gives two
   * clicks away.
   *
   * That guidance did not work for a long time afterwards, for reasons that had
   * nothing to do with this block — see the audio node above.
   *
   * It was also mistyped — the core `video` type with the default `so` provider
   * (which `PluginVideoEmbed` deliberately skips) and a 350×615 box, for a file
   * with nothing to show.
   */
};

/**
 * Cover block as an Undangon {@link EditorPlugin}. Runs on every surface: the
 * editor (so the block appears in the panel) and headless preview/production
 * (so the `data-env`-driven open/close/audio `script` wires up). Registered via
 * `UNDANGON_RUNTIME_PLUGINS` in `runtime-plugins.ts`.
 */
export const PluginCoverBlock: EditorPlugin = {
  name: "cover-block",
  label: "Cover Block",
  plugin: GjsPluginCoverBlock,
  environments: ["editor", "preview", "production"],
};

type CoverModel = Component & {
  __srgSyncOpen(): void;
};

const script = function (
  this: HTMLElement,
  props: {
    forceOpen?: boolean;
    initialValue?: boolean;
  },
) {
  const dialog = this;
  const doc = dialog.ownerDocument;

  /**
   * ✅ The single state setter.
   *
   * The attribute and class names are literals rather than `DIALOG_OPEN_ATTR`
   * on purpose: GrapesJS **stringifies** this function into the published page,
   * so nothing in module scope is reachable from inside it.
   */
  const setOpen = (open: boolean): void => {
    dialog.classList.toggle("is-open", open);
    dialog.setAttribute("data-open", open ? "true" : "false");
  };

  /**
   * No `[data-env]` in the document means **the editor canvas** — that attribute
   * is stamped by `renderPublicProject`, which only runs for preview and
   * production.
   *
   * This defaulted to `"production"`, which is what made `forceOpen` unreachable
   * on the canvas — a designer could never open the cover to work on it. Same
   * defect, and same fix, as the RSVP block.
   */
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  /**
   * 🎨 The editor canvas: paint whichever state the designer asked for, and bind
   * **nothing**.
   *
   * The absence of this branch was the whole bug. Without it the canvas ran the
   * production runtime: `setOpen(initialValue)` — default `true` — pinned a
   * `fixed inset-0 z-50` panel over the entire frame and re-asserted it on every
   * script re-run, because GrapesJS fires `rerender` on any `script-props` change.
   * A designer could not reach anything underneath and resorted to the Layers eye
   * toggle, which writes a *persisted, publishing* `display: none`. Every sibling
   * block (Gallery, Countdown, RSVP, Wishes, Gift) already had this branch; the
   * cover was the one that did not.
   *
   * `forceOpen` was meant to be exactly this switch and never worked: the `env`
   * sniff above defaulted a missing `[data-env]` to `"production"`, which is
   * precisely the canvas, so `allowForceOpen` was always false and the checkbox
   * did nothing. Both halves are fixed now — the default is `"editor"`, and the
   * trait is read here rather than being ANDed against an env test, so it is
   * editor-only *by construction* rather than by a boolean somebody can get wrong.
   *
   * Two consequences worth knowing:
   *
   * - **Closed on the canvas means invisible, not absent.** The cover keeps
   *   `fixed inset-0`, and `data-[open=false]:opacity-0` +
   *   `data-[open=false]:pointer-events-none` are what let a designer work on the
   *   sections underneath. It stays reachable through the Layers panel, which is
   *   also where you go to switch it back on — a selection outline composites at
   *   the element's own opacity, so selecting a closed cover shows nothing on the
   *   canvas.
   * - **Open on the canvas gates entrance animations**, and correctly so:
   *   `animation/runtime.ts` holds every entrance behind
   *   `.srg-dialog[data-open="true"]`, and `anim:preview` runs that real runtime
   *   on the canvas. So `anim:preview` with the cover shown reproduces what a
   *   guest sees before they open it. Uncheck this to preview the page behind it.
   *   Left driven by `initialValue` — which defaults to `true` — this silently
   *   stamped every animated element on the page invisible instead.
   */
  if (env === "editor") {
    setOpen(Boolean(props.forceOpen));
    return;
  }

  const initialOpen = Boolean(props.initialValue);

  // 🔒 Prevent duplicate bindings
  type DialogInternals = {
    click?: (e: MouseEvent) => void;
    keydown?: (e: KeyboardEvent) => void;
  };

  const internals = dialog as HTMLElement & {
    __srgDialog?: DialogInternals;
  };

  // Cleanup on rerender
  if (internals.__srgDialog) {
    internals.__srgDialog.click &&
      doc.removeEventListener("click", internals.__srgDialog.click);
    internals.__srgDialog.keydown &&
      doc.removeEventListener("keydown", internals.__srgDialog.keydown);
  }

  const playAudio = () => {
    const audio =
      (dialog.querySelector(".media-player") as HTMLVideoElement) || null;

    if (audio === null) return;

    audio.play();
  };

  /**
   * 🟢 Initial state — now a no-op in the common case, and deliberately kept.
   *
   * The markup already carries the right `data-open` (`__srgSyncOpen` writes it),
   * which is what removed the flash. This re-asserts it for the one case the
   * markup cannot cover: a document saved before that sync existed.
   */
  setOpen(initialOpen);

  // 🖱️ Click handler
  const onClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (!target || !dialog.contains(target)) return;

    if (target.closest(".srg-dialog-open")) {
      setOpen(true);
      return;
    }

    if (target.closest(".srg-dialog-close")) {
      playAudio();
      setOpen(false);
      return;
    }

    if (target.closest(".srg-dialog-toggle")) {
      const isOpen = dialog.getAttribute("data-open") === "true";
      setOpen(!isOpen);
    }
  };

  // ⌨️ ESC handler
  const onKeydown = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // Bind
  doc.addEventListener("click", onClick);
  doc.addEventListener("keydown", onKeydown);

  // Save refs for cleanup
  internals.__srgDialog = {
    click: onClick,
    keydown: onKeydown,
  };
};
