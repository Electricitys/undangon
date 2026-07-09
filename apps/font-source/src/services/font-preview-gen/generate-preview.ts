import path from "node:path";
import { normalizeFamily } from "./helper/normalize-family";
import { existsSync, writeFileSync } from "node:fs";
import { FontPreviewGenerator } from "@repo/font-preview-gen/dist";

const dir = path.join(__dirname, "../../../images");

export const fontGenLightMode = new FontPreviewGenerator({
  color: "black",
});
export const fontGenDarkMode = new FontPreviewGenerator({
  color: "white",
});

export const getFontPath = async (family: string) => {
  const filename = `${normalizeFamily(family)}_preview.webp`;
  const filePath = path.join(dir, filename);
  return filePath;
};

export const generatePreview = async (family: string) => {
  const buffer = await fontGenLightMode.generate(family, `${family}`);
  const filename = `${normalizeFamily(family)}_preview.webp`;
  const filePath = path.join(dir, filename);
  if (existsSync(filePath)) {
    return filePath;
  }
  writeFileSync(filePath, buffer);
  return filePath;
};
