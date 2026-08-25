import path from "node:path";
import { normalizeFamily } from "./helper/normalize-family";
import { existsSync, writeFileSync } from "node:fs";
import { FontPreviewGenerator } from "@repo/font-preview-gen/dist";

/**
 * Where generated previews are cached.
 *
 * `FONT_CACHE_DIR` is not optional in a container, it is the whole point. The
 * fallback below counts directory levels from wherever this module happens to
 * sit, and that moves between dev and a build: under `tsx` this file is at
 * `src/services/font-preview-gen/`, so three levels up is the app root — but
 * rollup emits ONE flat `dist/index.js`, so the same expression resolves three
 * levels up from `dist/`, i.e. *above* the app root. The image therefore sets
 * the variable explicitly and mounts a volume there rather than depending on
 * that arithmetic staying true.
 */
const dir = process.env.FONT_CACHE_DIR || path.join(import.meta.dirname, "../../../images");

export const fontGenLightMode = new FontPreviewGenerator({
  color: "black",
  backgroundColor: "transparent",
  textAlign: "left",
  height: 70,
  fontSize: 60,
});
export const fontGenDarkMode = new FontPreviewGenerator({
  color: "white",
  backgroundColor: "transparent",
  textAlign: "left",
  height: 70,
  fontSize: 60,
});

export const getFontPath = (family: string) => {
  const filename = `${normalizeFamily(family)}_preview.webp`;
  const filePath = path.join(dir, filename);
  return filePath;
};

export const generatePreview = async (family: string) => {
  const filePath = getFontPath(family);
  const slug = normalizeFamily(family);
  const result = {
    slug: slug,
    filePath: filePath,
    endpoint: `/api/font/${slug}/preview`,
  };
  if (existsSync(filePath)) {
    return result;
  }
  const buffer = await fontGenLightMode.generate(family, `${family}`);
  writeFileSync(filePath, buffer);
  return result;
};
