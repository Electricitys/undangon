import { Plugin } from "grapesjs";
import { BLOCK_CATEGORY_BASIC } from "../../blocks/categories";

/**
 * The primitives — text, image, link, button, video, map.
 *
 * These are the blocks with no behaviour of their own: markup a designer drops and
 * styles, as opposed to the invitation sections (cover, RSVP, wishes, gift) which
 * carry a serialized `script` and live in `apps/web`. Layout lives in
 * `PluginColumns`, which registers the one block in the **Layout** category.
 *
 * There used to be a `category?: string` option here, defaulting to `"Seragam"`.
 * It was dead — no call site ever passes `pluginsOpts`, so the default always won —
 * and four of these blocks bypassed it with the literal anyway, so overriding it
 * would have split one category in two. Categories are now declared once, in
 * `blocks/categories.ts`.
 *
 * Two blocks are gone from here entirely: `srg-header-1` and `srg-header-2` were
 * unmodified **Tailblocks demo navbars**, complete with a hardcoded "Tailblocks"
 * wordmark and links reading "First Link" through "Fourth Link". They were
 * scaffolding that shipped, they carried a third party's branding onto a
 * customer's page, and an invitation has no navbar. Nothing references them —
 * saved documents hold the parsed component tree, never a block id — so removing
 * them cannot affect anything already built.
 */
export const GjsPluginBasicBlocks: Plugin = (editor) => {
  const bm = editor.BlockManager;
  const category = BLOCK_CATEGORY_BASIC;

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
    category,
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
    category,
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
    category,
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
  /**
   * There was an `srg-map-1` block here, dropping a bare core `type: "map"`. It is
   * superseded by `PluginLocation`'s **Lokasi** section, for two reasons that both
   * matter more than having a map primitive:
   *
   * 1. **It shipped an always-on third-party request.** `ComponentMap`'s constructor
   *    composes its `src` from the model, so the Google URL was in the published HTML
   *    and every guest's browser fetched it on load — disclosing their IP, user agent
   *    and the referring invitation URL, with no way to make it opt-in. The Lokasi
   *    block defaults to click-to-load.
   * 2. **Its address could not be bound to a content field.** `address` is a plain
   *    `changeProp` trait and the bind picker writes only `content` and `src`, so a
   *    customer could not change their own venue without opening the editor.
   *
   * Core `map` remains a legal component type — it is GrapesJS's, and documents that
   * already contain one keep rendering. There is simply one way to put a venue on a
   * page now. Same treatment `srg-audio-1` got from the cover block.
   */
};
