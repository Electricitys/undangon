import { performance } from "node:perf_hooks";
import express from "express";
import { fetchListFromFontSource } from "./fetch-list-from-fontsource";
import { generatePreview } from "./generate-preview";

const router = express.Router();

router.route("/sync-fontsources").get(async (req, res) => {
  const list = await fetchListFromFontSource();
  const result: { family: string; path: string }[] = [];
  const errors: { family: string; error: any }[] = [];
  for (const font of list) {
    try {
      const { filePath } = await generatePreview(font.family);
      result.push({
        family: font.family,
        path: filePath,
      });
    } catch (err: any) {
      errors.push({
        family: font.family,
        error: err.message,
      });
    }
  }
  res.send({ result, errors });
});

router.route("/:font_family").get(async (req, res, next) => {
  const fontFamily = req.params["font_family"];
  const elapsedStart = performance.now();
  const { endpoint, slug } = await generatePreview(fontFamily);
  const elapsedEnd = performance.now();
  res.send({
    message: "Font was generated",
    elapsed: elapsedEnd - elapsedStart,
    value: req.params.font_family,
    endpoint: endpoint,
    slug: slug,
  });
});

router.route("/:font_family/preview").get(async (req, res) => {
  const fontFamily = req.params["font_family"];
  const { filePath } = await generatePreview(fontFamily);
  res.sendFile(filePath);
});

export const fontGenRouter = router;
