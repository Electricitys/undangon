import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";

type CoverBlockOptions = {
  category?: string;
};

export const GjsPluginCoverBlock: Plugin<CoverBlockOptions> = (
  editor,
  config,
) => {
  const { category = "Seragam" } = config;
  const bm = editor.BlockManager;

  // Define a new custom component
  editor.Components.addType("srg-comp-cover-1", {
    model: {
      defaults: {
        name: "Cover",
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
        components: `
          <div data-gjs-name="container" class="absolute inset-0">
            <video data-gjs-name="audio" class="media-player hidden" src="https://placeholder.guru/api/audio?type=speech"></video>
            <div data-gjs-name="backdrop" class="empty absolute inset-0 p-4">
              <div data-gjs-name="background" class="relative w-xs h-full mx-auto rounded-xl overflow-hidden">
                <img class="size-full object-cover" src="https://placehold.co/400x600?text=Cover+Image"/>
              </div>
              <div data-gjs-name="background-overlay" class="absolute inset-0 bg-black/70 pointer-events-none empty"></div>
            </div>

            <div data-gjs-name="content" class="relative w-xs py-4 h-full mx-auto flex flex-col justify-end">
              <div class="text-white p-4 mb-4">
                <p class="text-xs">We invite you to The Wedding of</p>
                <h1 class="text-2xl font-semibold">
                  John <span class="text-sm block">&</span> Jane
                </h1>
              </div>
              <div class="p-4">
                <button
                  data-gjs-name="Close Button"
                  class="srg-dialog-close px-2 py-1 text-sm font-semibold rounded-full min-w-1/2 text-white bg-black"
                >
                  <span>Open Invitation</span>
                </button>
              </div>
            </div>
          </div>
        `,
        traits: [
          "name",
          {
            type: "checkbox",
            name: "forceOpen",
            label: "Force Open",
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

  bm.add("srg-audio-1", {
    category,
    activate: true,
    select: true,
    label: "Audio",
    media: `<svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M10,15L15.19,12L10,9V15M21.56,7.17C21.69,7.64 21.78,8.27 21.84,9.07C21.91,9.87 21.94,10.56 21.94,11.16L22,12C22,14.19 21.84,15.8 21.56,16.83C21.31,17.73 20.73,18.31 19.83,18.56C19.36,18.69 18.5,18.78 17.18,18.84C15.88,18.91 14.69,18.94 13.59,18.94L12,19C7.81,19 5.2,18.84 4.17,18.56C3.27,18.31 2.69,17.73 2.44,16.83C2.31,16.36 2.22,15.73 2.16,14.93C2.09,14.13 2.06,13.44 2.06,12.84L2,12C2,9.81 2.16,8.2 2.44,7.17C2.69,6.27 3.27,5.69 4.17,5.44C4.64,5.31 5.5,5.22 6.82,5.16C8.12,5.09 9.31,5.06 10.41,5.06L12,5C16.19,5 18.8,5.16 19.83,5.44C20.73,5.69 21.31,6.27 21.56,7.17Z" />
          </svg>`,
    content: {
      type: "video",
      name: "Audio",
      src: "https://placeholder.guru/api/audio?type=speech",
      style: {
        height: "350px",
        width: "615px",
      },
    },
  });
};

/**
 * Cover block as an Undangon {@link EditorPlugin}. Runs on every surface: the
 * editor (so the block appears in the panel) and headless preview/production
 * (so the `data-env`-driven open/close/audio `script` wires up). Registered via
 * `UNDANGON_EDITOR_PLUGINS` in `editor-config.tsx`.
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

  // 🌍 ENV detection
  const env =
    doc.querySelector("[data-env]")?.getAttribute("data-env") ?? "production";

  const isProduction = env === "production";
  const isPreview = env === "preview";

  // 🚫 forceOpen disabled for SSR/export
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
