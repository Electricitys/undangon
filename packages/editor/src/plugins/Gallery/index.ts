// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginGalleryBlock } from "./grapesjs-plugin";

/**
 * *Galeri* — a photo grid with a lightbox.
 *
 * **`environments` must include all three.** The lightbox is entirely script-driven, so
 * without `production` a published gallery is a grid whose cards look clickable and are
 * not.
 */
export const PluginGalleryBlock: Plugin = {
  name: "gallery-block",
  label: "Gallery Block",
  plugin: GjsPluginGalleryBlock,
  environments: ["editor", "preview", "production"],
};

export {
  GALLERY_CLASS,
  GALLERY_COMPONENT_TYPE,
  GALLERY_ITEM_CLASS,
  galleryGrid,
  gallerySection,
  gallerySectionComponents,
  photoCard,
} from "./definitions";
