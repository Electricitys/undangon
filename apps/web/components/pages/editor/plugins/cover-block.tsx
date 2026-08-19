import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "@repo/editor/blocks";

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
 * 2. **`forceOpen` did nothing.** The script defaulted `env` to `"production"`
 *    when no `[data-env]` element was present — which is exactly the editor,
 *    since that attribute is stamped only by `renderPublicProject`. So
 *    `allowForceOpen` was always false on the canvas and a designer could never
 *    open the cover to style what sits underneath it. Missing `[data-env]` now
 *    means `"editor"`, and the trait is relabelled to say what it is for.
 * 3. **It was not addressed to anyone.** The cover is where "Kepada Yth. …"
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
        "script-props": ["forceOpen", "initialValue"],
        attributes: {
          class: [
            "srg-dialog",
            "fixed",
            "inset-0",
            "z-50",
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
          "data-open": "false", // ⬅️ controlled by initialValue
        },
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "absolute inset-0" },
            components: [
              {
                tagName: "video",
                name: "Audio",
                attributes: {
                  "data-gjs-name": "audio",
                  class: "media-player hidden",
                  src: "https://placeholder.guru/api/audio?type=speech",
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
          {
            type: "checkbox",
            name: "forceOpen",
            // Renamed from "Force Open", which read like a runtime behaviour and
            // was one of the reasons nobody noticed it never worked.
            label: "Preview: hold open in editor",
            changeProp: true,
            default: false,
          },
          {
            type: "checkbox",
            name: "initialValue",
            label: "Initial Open",
            changeProp: true,
            default: true,
          },
        ],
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
   * No `[data-env]` in the document means **the editor canvas** — that attribute
   * is stamped by `renderPublicProject`, which only runs for preview and
   * production.
   *
   * This defaulted to `"production"`, which made `allowForceOpen` below always
   * false on the canvas: the "hold open" trait was unreachable, so a designer
   * could never open the cover to style the panel underneath it. Same defect, and
   * same fix, as the RSVP block.
   */
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  const isProduction = env === "production";
  const isPreview = env === "preview";

  // 🚫 An editor-only affordance: holding the cover open must never leak into a
  // rendered page, where the guest's own click is the only thing that opens it.
  const allowForceOpen = !isProduction && !isPreview;
  const forceOpen = Boolean(props.forceOpen) && allowForceOpen;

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

  // ✅ Single state setter
  const setOpen = (open: boolean): void => {
    dialog.classList.toggle("is-open", open);
    dialog.setAttribute("data-open", open ? "true" : "false");
  };

  const playAudio = () => {
    const audio =
      (dialog.querySelector(".media-player") as HTMLVideoElement) || null;

    if (audio === null) return;

    audio.play();
  };

  // 🟢 Initial state (runs every render, safe)
  if (forceOpen) {
    setOpen(true);
  } else {
    setOpen(initialOpen);
  }

  // 🖱️ Click handler
  const onClick = (e: MouseEvent): void => {
    if (forceOpen) return;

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
    if (forceOpen) return;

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
