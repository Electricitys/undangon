import express from "express";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import slugify from "slugify";
import { fetchListFromFontSource } from "./fetch-list-from-fontsource";
import { generatePreview } from "./generate-preview";
import { normalizeFamily } from "./helper/normalize-family";

const router = express.Router();

const dir = path.join(__dirname, "../../../images");

router.route("/sync-fontsources").get(async (req, res) => {
  console.log("SYNC");
  const list = await fetchListFromFontSource();
  const result: string[] = [];
  for (const font of list) {
    result.push(await generatePreview(font.family));
  }
  res.send({ result });
});

router.route("/:font_family").get(async (req, res) => {
  const fontFamily = req.params["font_family"];
  const filePath = await generatePreview(fontFamily);
  res.send({
    message: "Font Family",
    value: req.params.font_family,
    path: filePath,
  });
});

router.route("/:font_family/preview").get(async (req, res) => {
  const fontFamily = req.params["font_family"];
  const filePath = await generatePreview(fontFamily);
  res.sendFile(filePath);
});

export const fontGenRouter = router;
