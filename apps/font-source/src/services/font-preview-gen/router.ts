import { fontGenWrapper } from "@repo/font-preview-gen/dist";
import express from "express";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import slugify from "slugify";

const router = express.Router();

const dir = path.join(__dirname, "../../../images");

const normalizeString = (str: string) => {
  return slugify(str, {
    lower: true,
    trim: true,
  });
};

router.route("/:font_family").get(async (req, res) => {
  const fontFamily = req.params["font_family"];
  const buffer = await fontGenWrapper(fontFamily, fontFamily);
  const filename = `${normalizeString(fontFamily)}_preview.webp`;
  const filePath = path.join(dir, filename);
  writeFileSync(filePath, buffer);
  res.send({
    message: "Font Family",
    value: req.params.font_family,
    path: filePath,
  });
});

router.route("/:font_family/preview").get(async (req, res) => {
  const fontFamily = req.params["font_family"];
  const filename = `${normalizeString(fontFamily)}_preview.webp`;
  const filePath = path.join(dir, filename);
  res.sendFile(filePath);
});

router.route("/sync").get(async (req, res) => {});

export const fontGenRouter = router;
