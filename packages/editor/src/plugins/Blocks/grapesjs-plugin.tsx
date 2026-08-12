import { Plugin } from "grapesjs";
import { attrsToString } from "./utils/attrs-to-string";

type BasicBlocksOptions = {
  category?: string;
};

export const GjsPluginBasicBlocks: Plugin<BasicBlocksOptions> = (
  editor,
  config,
) => {
  const { category = "Seragam" } = config;
  const bm = editor.BlockManager;
  // const Components = editor.Components;

  const step = 0.2;
  const minDim = 1;
  const currentUnit = 1;
  const resizerBtm: Record<string, any> = {
    tl: 0,
    tc: 0,
    tr: 0,
    cl: 0,
    cr: 0,
    bl: 0,
    br: 0,
    minDim,
  };

  const resizerRight: Record<string, any> = {
    ...resizerBtm,
    cr: 1,
    bc: 0,
    currentUnit,
    minDim,
    step,
  };

  const clsRow = "srg-layout-row";
  const clsCell = "srg-layout-col";

  const rowAttr = {
    // class: clsRow,
    "data-gjs-droppable": `.${clsCell}`,
    "data-gjs-resizable": resizerBtm,
    "data-gjs-name": "Row",
    // "data-gjs-type": "row",
  };

  const colAttr: Record<string, any> = {
    // class: clsCell,
    "data-gjs-draggable": `.${clsRow}`,
    "data-gjs-resizable": resizerRight,
    "data-gjs-name": "Cell",
  };

  const rowAttrs = attrsToString(rowAttr);
  const colAttrs = attrsToString(colAttr);
  // const attrRow = "data-layout-row";
  // const labelRow = "Row";

  bm.add("srg-grid-1", {
    category,
    label: "1 Grid",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-1 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });
  bm.add("srg-grid-2", {
    category,
    label: "2 Grid",
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h8V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM13 20h8V4h-8v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-2 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });
  bm.add("srg-grid-3", {
    category,
    label: "3 Grid",
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h4V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM17 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1ZM9.5 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-3 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });

  bm.add("srg-header-1", {
    category: "Header",
    label: "Header 1",
    media: `<svg viewBox="0 0 24 24">
        <path fill="currentColor" d="M22 9c0-.6-.5-1-1.25-1H3.25C2.5 8 2 8.4 2 9v6c0 .6.5 1 1.25 1h17.5c.75 0 1.25-.4 1.25-1V9Zm-1 6H3V9h18v6Z"></path>
        <path fill="currentColor" d="M15 10h5v1h-5zM15 13h5v1h-5zM15 11.5h5v1h-5z"></path>
      </svg>`,
    content: `
    <header class="text-gray-600 body-font">
      <div class="container mx-auto flex flex-wrap p-5 flex-col md:flex-row items-center">
        <a class="flex title-font font-medium items-center text-gray-900 mb-4 md:mb-0">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" class="w-10 h-10 text-white p-2 bg-indigo-500 rounded-full" viewBox="0 0 24 24">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path>
          </svg>
          <span class="ml-3 text-xl">Tailblocks</span>
        </a>
        <nav class="md:ml-auto flex flex-wrap items-center text-base justify-center">
          <a class="mr-5 hover:text-gray-900">First Link</a>
          <a class="mr-5 hover:text-gray-900">Second Link</a>
          <a class="mr-5 hover:text-gray-900">Third Link</a>
          <a class="mr-5 hover:text-gray-900">Fourth Link</a>
        </nav>
        <button class="inline-flex items-center bg-gray-100 border-0 py-1 px-3 focus:outline-none hover:bg-gray-200 rounded text-base mt-4 md:mt-0">Button
          <svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" class="w-4 h-4 ml-1" viewBox="0 0 24 24">
            <path d="M5 12h14M12 5l7 7-7 7"></path>
          </svg>
        </button>
      </div>
    </header>
    `,
  });
  bm.add("srg-header-2", {
    category: "Header",
    label: "Header 2",
    media: `<svg viewBox="0 0 24 24">
        <path fill="currentColor" d="M22 9c0-.6-.5-1-1.25-1H3.25C2.5 8 2 8.4 2 9v6c0 .6.5 1 1.25 1h17.5c.75 0 1.25-.4 1.25-1V9Zm-1 6H3V9h18v6Z"></path>
        <path  fill="currentColor" d="M15 10h5v1h-5zM15 13h5v1h-5zM15 11.5h5v1h-5z"></path>
      </svg>`,
    content: `
    <header class="text-gray-600 body-font">
      <div class="container mx-auto flex flex-wrap p-5 flex-col md:flex-row items-center">
        <a class="flex title-font font-medium items-center text-gray-900 mb-4 md:mb-0">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" class="w-10 h-10 text-white p-2 bg-indigo-500 rounded-full" viewBox="0 0 24 24">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path>
          </svg>
          <span class="ml-3 text-xl">Tailblocks</span>
        </a>
        <nav class="md:ml-auto md:mr-auto flex flex-wrap items-center text-base justify-center">
          <a class="mr-5 hover:text-gray-900">First Link</a>
          <a class="mr-5 hover:text-gray-900">Second Link</a>
          <a class="mr-5 hover:text-gray-900">Third Link</a>
          <a class="mr-5 hover:text-gray-900">Fourth Link</a>
        </nav>
        <button class="inline-flex items-center bg-gray-100 border-0 py-1 px-3 focus:outline-none hover:bg-gray-200 rounded text-base mt-4 md:mt-0">Button
          <svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" class="w-4 h-4 ml-1" viewBox="0 0 24 24">
            <path d="M5 12h14M12 5l7 7-7 7"></path>
          </svg>
        </button>
      </div>
    </header>
    `,
  });

  bm.add("srg-button-1", {
    category,
    label: "Button",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,
    content: `<button class="p-2 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium bg-primary"><span data-gjs-name="label">Click Here</span></button>`,
  });
  bm.add("srg-text-1", {
    category,
    activate: true,
    select: true,
    label: "Text",
    media: `<svg viewBox="0 0 24 24">
          <path fill="currentColor" d="M18.5,4L19.66,8.35L18.7,8.61C18.25,7.74 17.79,6.87 17.26,6.43C16.73,6 16.11,6 15.5,6H13V16.5C13,17 13,17.5 13.33,17.75C13.67,18 14.33,18 15,18V19H9V18C9.67,18 10.33,18 10.67,17.75C11,17.5 11,17 11,16.5V6H8.5C7.89,6 7.27,6 6.74,6.43C6.21,6.87 5.75,7.74 5.3,8.61L4.34,8.35L5.5,4H18.5Z" />
        </svg>`,
    content: {
      type: "text",
      content: "Insert your text here",
      style: { padding: "10px" },
    },
  });
  bm.add("srg-image-1", {
    category: "Seragam",
    select: true,
    activate: true,
    label: "Image",
    media: `<svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M21,3H3C2,3 1,4 1,5V19A2,2 0 0,0 3,21H21C22,21 23,20 23,19V5C23,4 22,3 21,3M5,17L8.5,12.5L11,15.5L14.5,11L19,17H5Z" />
          </svg>`,
    content: {
      style: { color: "black" },
      type: "image",
    },
  });
  bm.add("srg-link-1", {
    category: "Seragam",
    select: true,
    activate: true,
    label: "Link",
    media: `<svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M3.9,12C3.9,10.29 5.29,8.9 7,8.9H11V7H7A5,5 0 0,0 2,12A5,5 0 0,0 7,17H11V15.1H7C5.29,15.1 3.9,13.71 3.9,12M8,13H16V11H8V13M17,7H13V8.9H17C18.71,8.9 20.1,10.29 20.1,12C20.1,13.71 18.71,15.1 17,15.1H13V17H17A5,5 0 0,0 22,12A5,5 0 0,0 17,7Z" />
          </svg>`,
    content: {
      type: "link",
      content: "Link",
      style: { color: "#d983a6" },
    },
  });
  bm.add("srg-video-1", {
    category: "Seragam",
    select: true,
    activate: true,
    label: "Video",
    media: `<svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M10,15L15.19,12L10,9V15M21.56,7.17C21.69,7.64 21.78,8.27 21.84,9.07C21.91,9.87 21.94,10.56 21.94,11.16L22,12C22,14.19 21.84,15.8 21.56,16.83C21.31,17.73 20.73,18.31 19.83,18.56C19.36,18.69 18.5,18.78 17.18,18.84C15.88,18.91 14.69,18.94 13.59,18.94L12,19C7.81,19 5.2,18.84 4.17,18.56C3.27,18.31 2.69,17.73 2.44,16.83C2.31,16.36 2.22,15.73 2.16,14.93C2.09,14.13 2.06,13.44 2.06,12.84L2,12C2,9.81 2.16,8.2 2.44,7.17C2.69,6.27 3.27,5.69 4.17,5.44C4.64,5.31 5.5,5.22 6.82,5.16C8.12,5.09 9.31,5.06 10.41,5.06L12,5C16.19,5 18.8,5.16 19.83,5.44C20.73,5.69 21.31,6.27 21.56,7.17Z" />
          </svg>`,
    /**
     * Defaults to a **YouTube no-cookie embed**, not a self-hosted file.
     *
     * The product does not host video — `media.upload.mimeTypes` is
     * `['image/*','audio/*']` and there is no CDN — so `provider` had to move off
     * GrapesJS's default of `so` (a `<video src>` pointing at a file we would have
     * to serve). `ytnc` is the privacy-preserving variant: it sets no tracking
     * cookies until the guest actually presses play.
     *
     * The three non-obvious values:
     * - `rel: 0` — GrapesJS defaults it to `1`, which lets YouTube suggest
     *   **unrelated videos from other channels** when the clip ends. On somebody's
     *   wedding invitation that is the wrong ending.
     * - `modestbranding: 1` drops the YouTube logo from the control bar.
     * - `classes` (not `class`) because a top-level `class` key is **silently
     *   dropped** by GrapesJS — the previous definition's `class: "w-full"` never
     *   applied. `aspect-video` matters because `videoId` defaults to `''`, so a
     *   freshly dropped block has no intrinsic size and would collapse to zero
     *   height.
     *
     * No `videoId` is seeded: an unconfigured block renders YouTube's own error
     * frame, which is a fair prompt to set the trait, and hardcoding a real third
     * party's video id would risk serving whatever that id later points at on a
     * public page.
     *
     * The resolved embed URL is written onto the model by `PluginVideoEmbed` —
     * without it the URL exists only on the canvas DOM and a published page gets
     * an empty iframe.
     */
    content: {
      type: "video",
      provider: "ytnc",
      rel: 0,
      modestbranding: 1,
      classes: ["w-full", "aspect-video"],
    },
  });
  bm.add("srg-map-1", {
    category: "Seragam",
    select: true,
    activate: true,
    label: "Map",
    media: `<svg viewBox="0 0 24 24">
           <path fill="currentColor" d="M20.5,3L20.34,3.03L15,5.1L9,3L3.36,4.9C3.15,4.97 3,5.15 3,5.38V20.5A0.5,0.5 0 0,0 3.5,21L3.66,20.97L9,18.9L15,21L20.64,19.1C20.85,19.03 21,18.85 21,18.62V3.5A0.5,0.5 0 0,0 20.5,3M10,5.47L14,6.87V18.53L10,17.13V5.47M5,6.46L8,5.45V17.15L5,18.31V6.46M19,17.54L16,18.55V6.86L19,5.7V17.54Z" />
         </svg>`,
    content: {
      type: "map",
      style: { height: "350px" },
    },
  });
};
