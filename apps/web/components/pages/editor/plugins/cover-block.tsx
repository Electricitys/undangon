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
  // const Components = editor.Components;

  editor.DomComponents.addType("srg-audio-player", {
    model: {
      defaults: {
        tagName: "audio",
        attributes: { controls: true },
        traits: [
          "src",
          {
            type: "checkbox",
            name: "autoplay",
            label: "Autoplay",
            changeProp: true,
          },
          { type: "checkbox", name: "loop", label: "Loop", changeProp: true },
          { type: "checkbox", name: "muted", label: "Muted", changeProp: true },
          {
            type: "select",
            name: "preload",
            label: "Preload",
            options: [
              { id: "auto", label: "Auto", value: "auto" },
              { id: "metadata", label: "Metadata", value: "metadata" },
              { id: "none", label: "None", value: "none" },
            ],
            changeProp: true,
          },
          { type: "checkbox", name: "hide", label: "Hide", changeProp: true },
        ],
        "script-props": ["preload", "autoplay", "loop", "muted"],
        script: scriptAudio,
      },
    },
  });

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
          <div class="coba">
            <div>
              <audio></audio>
              <button class="srg-dialog-open">Open</button>
              <button data-gjs-name="Close Button" class="srg-dialog-close">Close</button>
              <button class="srg-dialog-toggle">Toggle</button>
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
          },
          {
            type: "checkbox",
            name: "initialValue",
            label: "Initial Open",
            changeProp: true,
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

const scriptAudio = function (
  this: HTMLAudioElement,
  props: {
    preload: "auto" | "metadata" | "none";
    autoplay: boolean;
    loop: boolean;
    src: string;
    muted: boolean;
    hide: boolean;
  },
) {
  const audioEl = this;
  const doc = audioEl.ownerDocument;

  console.log(props);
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
