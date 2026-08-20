import { normalizeLegacyMedia } from "../../../render/normalize-legacy-media";
import { normalizeVideoSrc } from "../../../render/normalize-video-src";
import { ProjectData } from "../provider";

/**
 * Ensures the collection fields GrapesJS expects are always present as arrays,
 * while preserving everything else on the incoming project data.
 *
 * Also promotes the legacy `(max-width: 599px)` rules to base — see
 * `render/normalize-legacy-media.ts` — so that reopening a document is enough to
 * persist the repair on its next save.
 *
 * Also migrates the two bound-image shapes that no longer load correctly. This
 * runs on `props.data` **before** `grapesjs.init`, which is the only place the
 * second migration can work at all: `ComponentImage`'s constructor copies
 * `attributes.src` over the `src` prop, so by the time a `Component` exists the
 * damage is already done and cannot be undone from outside.
 *
 * `render/normalize-video-src.ts` is the same migration for a `video`'s `src`,
 * under the same constraint — `ComponentVideo` extends `ComponentImage`, so it
 * inherits that constructor copy verbatim. It is called from here rather than
 * folded into `walk` below because the render path needs it too and there is no
 * reason for two walkers.
 */

const DATA_VARIABLE = "data-variable";

type Node = Record<string, unknown>;

const isRecord = (value: unknown): value is Node =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** A `data-variable` resolver object, as opposed to a literal path string. */
const isResolver = (value: unknown): value is Node =>
  isRecord(value) && value.type === DATA_VARIABLE;

/**
 * Repairs one node, returning it (mutated in place is fine — the caller works on
 * a structural clone).
 *
 * ### 1. The legacy repeat image — `type: "default"` with the resolver on the attribute
 *
 * Bound images inside a repeat used to be a plain `img` carrying their resolver
 * in `attributes.src`, to dodge `ComponentImageView.updateSrc`. That cost the
 * image type entirely (no asset manager, no resize, labelled "Default"). The
 * view is fixed at source now, so these convert back to an ordinary
 * `type: "image"` bound through the `src` prop.
 *
 * ### 2. The poisoned mirror — a resolver in the prop **and** a string attribute
 *
 * `updateSrc` used to write each render's resolved src into `attributes.src`,
 * and that got saved alongside the resolver. On the next load the constructor
 * copies the attribute over the prop, and setting a resolver-held key to a plain
 * string destroys its listener — so the binding is gone for good:
 *
 * ```
 * saved after view : {"attributes":{"src":"/hero.jpg"},"src":{…resolver}}
 * reloaded, resaved: {"attributes":{"src":"/hero.jpg"}}      ← resolver gone
 * ```
 *
 * Dropping the stale attribute before load rescues every document that was saved
 * in that state but has not yet been reopened. A document already past that
 * point is **not** recoverable here — its resolver is no longer in the JSON, and
 * the image has to be re-bound by hand.
 *
 * An image with a string `attributes.src` and no prop resolver is an ordinary
 * static image and is left exactly as it is.
 */
const repairImage = (node: Node): void => {
  const attributes = isRecord(node.attributes) ? node.attributes : undefined;
  const attrSrc = attributes?.src;

  // 1. Legacy repeat image.
  if (node.tagName === "img" && node.type !== "image" && isResolver(attrSrc)) {
    node.type = "image";
    node.src = attrSrc;
    delete attributes!.src;
    delete node.tagName;
    // Hand-supplied stand-ins for the image type's own traits, no longer needed.
    delete node.traits;
    return;
  }

  // 2. Poisoned mirror on a real image.
  if (node.type === "image" && isResolver(node.src) && typeof attrSrc === "string") {
    delete attributes!.src;
  }
};

/** Depth-first over a component tree, repairing images. */
const walk = (node: unknown): void => {
  if (Array.isArray(node)) {
    node.forEach(walk);
    return;
  }
  if (!isRecord(node)) return;

  repairImage(node);
  walk(node.components);
};

/** Every component tree in the project: each page's frames, plus any symbols. */
const repairPages = (data: Node): void => {
  if (Array.isArray(data.pages)) {
    for (const page of data.pages) {
      if (!isRecord(page)) continue;
      walk(page.component);
      if (!Array.isArray(page.frames)) continue;
      for (const frame of page.frames) {
        if (isRecord(frame)) walk(frame.component);
      }
    }
  }
  // Symbols are a second tree that owns real components.
  if (Array.isArray(data.symbols)) walk(data.symbols);
};

export const normalizeProjectData = (
  data: Partial<ProjectData> = {},
): ProjectData => {
  const next = {
    ...data,
    pages: data.pages ?? [],
    styles: data.styles ?? [],
    assets: data.assets ?? [],
    fontFamilies: data.fontFamilies ?? [],
  } as ProjectData;

  // Cloned rather than mutated: callers pass data Next may have cached and the
  // editor holds in a `useMemo`, matching `withoutCollectionArtifacts`' contract.
  const cloned = JSON.parse(JSON.stringify(next)) as ProjectData;
  repairPages(cloned as unknown as Node);
  // `normalizeVideoSrc` owns the same repair for a `video`'s `src`, for the same
  // reason and with the same before-`init` constraint — it lives beside the
  // render path's copy so a published invitation is fixed too.
  return normalizeLegacyMedia(normalizeVideoSrc(cloned));
};
