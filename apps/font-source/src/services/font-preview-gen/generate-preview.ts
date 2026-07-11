import path from "node:path";
import { normalizeFamily } from "./helper/normalize-family";
import { existsSync, writeFileSync } from "node:fs";
import { FontPreviewGenerator } from "@repo/font-preview-gen/dist";

const dir = path.join(__dirname, "../../../images");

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
  if (existsSync(filePath)) {
    return filePath;
  }
  const buffer = await fontGenLightMode.generate(family, `${family}`);
  writeFileSync(filePath, buffer);
  return filePath;
};
