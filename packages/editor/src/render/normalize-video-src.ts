/**
 * Drops the `src` **attribute** off a video, so the model prop is the only place
 * a source lives.
 *
 * ## What went wrong
 *
 * `plugins/VideoEmbed/grapesjs-plugin.ts` used to write each resolved embed URL
 * into `attributes.src`. That reads as a harmless duplicate of the model's `src`
 * prop. It is not, because GrapesJS resolves the two in opposite directions:
 *
 * - `ComponentImage.getAttrToHTML` — `ComponentVideo` extends `ComponentImage` —
 *   emits `attr.src` from the **prop**, so *within* an editing session the prop
 *   wins and everything looks correct;
 * - `ComponentImage`'s **constructor** copies `attributes.src` **over** the prop
 *   on load, so on the way *in* the attribute wins.
 *
 * The Video block seeds `provider: "ytnc"`, so merely dropping it baked a YouTube
 * URL into the attribute before the designer touched anything. Switching the
 * provider to self-hosted and picking a file wrote the prop and left that seed
 * behind:
 *
 * ```
 * saved            : {"attributes":{"src":"…youtube-nocookie.com/embed/?…"},"src":"/media/clip.mp4"}
 * that session     : <video src="/media/clip.mp4">        ← what the designer saw
 * after a reload   : <video src="…youtube-nocookie.com/…"> ← what guests got
 * ```
 *
 * This is the same trap `components/Editor/helper/normalize-project-data.ts`
 * documents as "the poisoned mirror" for bound images. Video was never covered.
 *
 * ## Why it has to run before `grapesjs.init`
 *
 * The constructor copy above happens while the `Component` is being built, so by
 * the time one exists the prop is already gone and nothing can recover it from
 * outside. `normalize-project-data.ts:12-16` makes the same point for images.
 *
 * ## Where this runs, and why in two places
 *
 * - `components/Editor/helper/normalize-project-data.ts` — on editor load, so
 *   reopening a document persists the repair on its next save.
 * - `render-project-data.ts` — on the public render path, so an invitation that is
 *   already published and never reopened is repaired too. That is what makes a
 *   database migration unnecessary.
 *
 * Idempotent by construction: once the attribute is gone there is nothing to match.
 */

/**
 * The three embed roots, taken from core's own `ComponentVideo` defaults
 * (`ytUrl`, `ytncUrl`, `viUrl`) rather than a hand-written pattern.
 */
const EMBED_ROOTS = [
  "https://www.youtube.com/embed/",
  "https://www.youtube-nocookie.com/embed/",
  "https://player.vimeo.com/video/",
];

/** GrapesJS's `ComponentVideo` default provider: self-hosted. */
const SELF_HOSTED = "so";

type Node = Record<string, unknown>;

const isRecord = (value: unknown): value is Node =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isEmbedUrl = (value: unknown): boolean =>
  typeof value === "string" && EMBED_ROOTS.some((root) => value.startsWith(root));

/**
 * Repairs one node in place. Returns whether anything changed, so the caller can
 * avoid cloning a project that has nothing wrong with it.
 *
 * Four cases, and only one of them is a plain delete:
 *
 * 1. **A resolver in the prop.** Always wins — a `data-variable` binding is not
 *    recoverable once overwritten, which is exactly what the constructor copy
 *    would do to it. Identical to `repairImage`'s second case.
 * 2. **An embed provider** (`yt` / `ytnc` / `vi`). *Promote* rather than delete: a
 *    document saved by the old plugin may hold the full URL in the attribute and
 *    an empty `videoId`, and `ComponentVideo`'s constructor calls `parseFromSrc`,
 *    which recovers `videoId` *and* the query parameters from the prop.
 *    `resolveEmbedSrc` then rewrites a canonical URL. Nothing can be lost.
 * 3. **Self-hosted with a real file in the prop.** Delete the attribute — this is
 *    the reported bug, and the prop is the file the designer picked.
 * 4. **Self-hosted with nothing in the prop.** If the attribute is an embed root
 *    it is the block's seed on a node nobody finished configuring, and a YouTube
 *    URL inside `<video src>` is not playable either way — drop it. Anything else
 *    is hand-authored or generated JSON (`video` is on the renderable allowlist),
 *    so promote it.
 */
export const repairVideoNode = (node: Node): boolean => {
  if (node.type !== "video") return false;

  const attributes = isRecord(node.attributes) ? node.attributes : undefined;
  if (!attributes || !("src" in attributes)) return false;

  const attrSrc = attributes.src;
  const prop = node.src;

  // 1. A binding always wins.
  if (isRecord(prop)) {
    delete attributes.src;
    return true;
  }

  // 2. An embed provider. `provider` is absent when it equals core's default,
  // which is `so` — so absent means self-hosted, not "unknown".
  const provider = typeof node.provider === "string" ? node.provider : SELF_HOSTED;
  if (provider !== SELF_HOSTED) {
    node.src = attrSrc;
    delete attributes.src;
    return true;
  }

  // 3. Self-hosted, and the prop holds the picked file.
  if (typeof prop === "string" && prop) {
    delete attributes.src;
    return true;
  }

  // 4. Self-hosted with an empty prop.
  if (isEmbedUrl(attrSrc)) {
    delete attributes.src;
    delete node.src;
    return true;
  }

  node.src = attrSrc;
  delete attributes.src;
  return true;
};

/** The read-only half of {@link repairVideoNode}: does this node need work? */
const needsRepair = (node: Node): boolean =>
  node.type === "video" &&
  isRecord(node.attributes) &&
  "src" in (node.attributes as Node);

/** Depth-first over a component tree. `mutate: false` only reports. */
const walk = (node: unknown, mutate: boolean): boolean => {
  if (Array.isArray(node)) {
    // `some` would short-circuit, which is wrong when mutating.
    return node.map((child) => walk(child, mutate)).some(Boolean);
  }
  if (!isRecord(node)) return false;

  const here = mutate ? repairVideoNode(node) : needsRepair(node);
  const below = walk(node.components, mutate);
  return here || below;
};

/** Every component tree in the project: each page's frames, plus any symbols. */
const walkProject = (data: Node, mutate: boolean): boolean => {
  let changed = false;

  if (Array.isArray(data.pages)) {
    for (const page of data.pages) {
      if (!isRecord(page)) continue;
      changed = walk(page.component, mutate) || changed;
      if (!Array.isArray(page.frames)) continue;
      for (const frame of page.frames) {
        if (isRecord(frame)) changed = walk(frame.component, mutate) || changed;
      }
    }
  }
  // Symbols are a second tree that owns real components.
  if (Array.isArray(data.symbols)) changed = walk(data.symbols, mutate) || changed;

  return changed;
};

/**
 * A whole project, repaired.
 *
 * Scans before it clones, because both callers pass data that is memoized
 * upstream — `normalizeProjectData`'s `useMemo`, Next's fetch cache — and a
 * needless new identity would re-run an editor init. Same contract as
 * `normalizeLegacyMedia`.
 */
export const normalizeVideoSrc = <T extends object>(data: T): T => {
  if (!isRecord(data)) return data;
  if (!walkProject(data as Node, false)) return data;

  const cloned = JSON.parse(JSON.stringify(data)) as T;
  walkProject(cloned as Node, true);
  return cloned;
};
