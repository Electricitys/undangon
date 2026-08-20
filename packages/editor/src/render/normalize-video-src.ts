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
 *
 * ## Two repairs, one module
 *
 * The file is named for the first one and now carries a second: **`autoplay`
 * without `muted`**. They are different bugs, but they are the same *kind* of
 * bug and they share everything that makes this module what it is — one walk over
 * the component trees, the two call sites, and above all the constraint that they
 * must run before `grapesjs.init`. Splitting them would mean a second walk over
 * the same three trees to no end.
 *
 * The name is left alone deliberately: [ADR 0026](../../../../docs/decisions/0026-the-canvas-element-is-the-published-element.md)
 * names this file, and an ADR is immutable — a rename would leave the record
 * pointing at nothing.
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
/**
 * `provider` is absent whenever it equals core's default, which **is** `so` — so
 * absent means self-hosted, not "unknown".
 */
const isSelfHosted = (node: Node): boolean =>
  (typeof node.provider === "string" ? node.provider : SELF_HOSTED) ===
  SELF_HOSTED;

/** Repair 1 applies: a source is sitting on the attribute. */
const hasStaleSrcAttribute = (node: Node): boolean =>
  isRecord(node.attributes) && "src" in node.attributes;

/**
 * Repair 2 applies: `autoplay` with no `muted`, which no browser will play.
 *
 * `!node.muted` covers both an explicit `false` and an absent key, and they do
 * mean the same thing here — `avoidDefaults: true` strips a prop equal to its
 * default on save, and core's default for `muted` is `false`.
 *
 * Not gated on the provider. A `<video>` needs the `muted` attribute and an
 * embed needs `&mute=1` in its URL, but both are derived from this one prop —
 * and for an embed the URL is rebuilt from the props at load, so setting it here
 * is enough to fix a stored YouTube video too.
 */
const needsMuteForAutoplay = (node: Node): boolean =>
  !!node.autoplay && !node.muted;

/** Repair 1, in place. Only ever called when {@link hasStaleSrcAttribute}. */
const repairSrc = (node: Node): void => {
  const attributes = node.attributes as Node;
  const attrSrc = attributes.src;
  const prop = node.src;

  // 1. A binding always wins.
  if (isRecord(prop)) {
    delete attributes.src;
    return;
  }

  // 2. An embed provider.
  if (!isSelfHosted(node)) {
    node.src = attrSrc;
    delete attributes.src;
    return;
  }

  // 3. Self-hosted, and the prop holds the picked file.
  if (typeof prop === "string" && prop) {
    delete attributes.src;
    return;
  }

  // 4. Self-hosted with an empty prop.
  if (isEmbedUrl(attrSrc)) {
    delete attributes.src;
    delete node.src;
    return;
  }

  node.src = attrSrc;
  delete attributes.src;
};

export const repairVideoNode = (node: Node): boolean => {
  if (node.type !== "video") return false;

  let changed = false;

  if (hasStaleSrcAttribute(node)) {
    repairSrc(node);
    changed = true;
  }

  /**
   * The second repair, and independent of the first — a node can need this one
   * with a perfectly clean `src`, which is exactly the case that was reported.
   *
   * `MEDIA_MODE_PRESET.video` would have set `muted`, but it runs only when a
   * designer *switches* the "Plays as" mode, and `video` is the default mode. So
   * anyone who accepted the default and ticked Autoplay by hand saved
   * `autoplay: true` with no `muted`, and every browser refuses to autoplay
   * audible media. `__srgMuteForAutoplay` stops new documents reaching that
   * state; this is for the ones already stored in it.
   */
  if (needsMuteForAutoplay(node)) {
    node.muted = true;
    changed = true;
  }

  return changed;
};

/**
 * The read-only half of {@link repairVideoNode}, and it **must** stay in step
 * with it: `normalizeVideoSrc` scans with this before it clones, so a rule this
 * does not recognise is a rule that silently never runs.
 */
const needsRepair = (node: Node): boolean =>
  node.type === "video" &&
  (hasStaleSrcAttribute(node) || needsMuteForAutoplay(node));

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
