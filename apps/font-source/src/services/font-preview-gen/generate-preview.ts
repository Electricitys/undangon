import path from "node:path";
import { normalizeFamily } from "./helper/normalize-family";
import { existsSync, writeFileSync } from "node:fs";
import { FontPreviewGenerator } from "@repo/font-preview-gen/dist";

const dir = path.join(import.meta.dirname, "../../../images");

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
