import { Plugin } from "grapesjs";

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
    label: "Cover",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,

    content: { type: "srg-comp-cover-1" },
  });

  bm.add("srg-audio-1", {
    category,
    label: "Audio",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,

    content: { type: "srg-audio-player" },
  });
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
