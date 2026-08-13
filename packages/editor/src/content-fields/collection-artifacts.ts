/**
 * Cleaning up after GrapesJS' repeater, on the write path.
 *
 * `ComponentDataCollection` renders N rows by *cloning* its single template item
 * into the live tree. Those clones are never serialized — `toJSON()` returns
 * `components: [firstChild]` — but two of their side effects land in the
 * stylesheet, which **is** serialized. Both were established by experiment; both
 * are silent, and one of them publishes a blank page.
 *
 * ### 1. Clone rules accumulate, forever
 *
 * `Component.clone()` copies every `#id`-keyed rule targeting the cloned subtree
 * into the CssComposer under a fresh id (`#i3fk` → `#i3fk-2`, `#i3fk-3`, …),
 * with no `avoidStore`. `CssComposer.store()` then writes them into
 * `projectData.styles`. On the next load the clones are rebuilt from data and
 * given *new* ids, so the previous round's rules match nothing — but they are
 * still saved, and the round after that adds another set on top.
 *
 * Measured over save → reload → save with a five-row collection and one styled
 * node: `styles` went 1 → 5 → 9 → 13 → 17. `renderPublicProject` calls
 * `getCss({ keepUnusedStyles: true })`, so every dead rule ships to the phone.
 *
 * This is not repeater-specific in principle — an orphan `#id` rule is dead
 * weight whoever minted it — so the sweep is written as the general thing it is.
 *
 * ### 2. `display:none` outlives the empty list that caused it
 *
 * `getCollectionItems` unconditionally does `firstChild.addStyle({display:'none'})`
 * and only restores the real value *inside* the per-row loop — which does not run
 * when the list is empty. Save while a list is empty and
 * `#<templateId>{display:none}` is baked into `data.styles`.
 *
 * The rule is written with `avoidStore`, which keeps it out of the component's
 * own props but **not** out of the CssComposer that `store()` reads.
 *
 * What makes it a bug rather than a wrinkle is the reload:
 * `rebuildChildrenFromCollection` early-returns when
 * `totalItems === components().length`, and after a load the template item is the
 * only child. So with **exactly one row** the restoring code never runs, and the
 * customer's first photo renders `display:none`. A second row fixes it; deleting
 * back to one breaks it again. Verified end to end.
 *
 * `contentFieldDefaults` seeding one placeholder row stops this being minted in
 * the common case. This handles the case that cannot be prevented — a customer
 * emptying the list — and repairs documents already saved with it.
 *
 * Pure, non-mutating and dependency-free, like its neighbour `data-source.ts`:
 * callers pass a document Next may have cached and the editor holds in a
 * `useMemo`.
 */

import { isPlainRecord, type ProjectDataLike } from "./data-source";

/** GrapesJS' repeater types. Local copies — this module imports no `grapesjs`. */
const COLLECTION_ITEM_TYPE = "data-collection-item";

/** Every `#id` token in a selector string. */
const ID_TOKEN_RE = /#([A-Za-z0-9_-]+)/g;

type StyleRuleLike = {
  selectors?: unknown;
  selectorsAdd?: unknown;
  style?: unknown;
  [key: string]: unknown;
};

/**
 * The ids a rule targets.
 *
 * Two storage shapes, both of which GrapesJS emits: `selectors` holds an id as
 * the string `"#i3fk"` (a class is the bare name, with no dot) or as a
 * `{ name, type }` object; `selectorsAdd` holds a whole raw selector string,
 * which is what `serializeBlock` and the AI palette writer produce.
 */
const idsTargetedBy = (rule: StyleRuleLike): string[] => {
  const out: string[] = [];

  const push = (raw: unknown) => {
    if (typeof raw !== "string") return;
    for (const match of raw.matchAll(ID_TOKEN_RE)) out.push(match[1]!);
  };

  if (Array.isArray(rule.selectors)) {
    for (const entry of rule.selectors) {
      if (typeof entry === "string") push(entry);
      else if (isPlainRecord(entry)) {
        // `type: 2` is GrapesJS' id selector; the name is stored without the `#`.
        if (entry.type === 2 && typeof entry.name === "string") {
          out.push(entry.name);
        } else push(entry.name);
      }
    }
  }
  push(rule.selectorsAdd);

  return out;
};

/** Walks a component tree, calling `visit` on every node. */
const walkComponents = (
  node: unknown,
  visit: (node: Record<string, unknown>) => void,
): void => {
  if (Array.isArray(node)) {
    for (const child of node) walkComponents(child, visit);
    return;
  }
  if (!isPlainRecord(node)) return;

  visit(node);
  walkComponents(node.components, visit);
};

/** Every component tree in the project: each page's frames, plus any symbols. */
const componentRoots = (pd: ProjectDataLike): unknown[] => {
  const roots: unknown[] = [];

  if (Array.isArray(pd.pages)) {
    for (const page of pd.pages) {
      if (!isPlainRecord(page)) continue;
      if (page.component !== undefined) roots.push(page.component);
      if (!Array.isArray(page.frames)) continue;
      for (const frame of page.frames) {
        if (isPlainRecord(frame) && frame.component !== undefined) {
          roots.push(frame.component);
        }
      }
    }
  }
  // Symbols are a second tree that owns real ids; a rule targeting one is live.
  if (Array.isArray(pd.symbols)) roots.push(pd.symbols);

  return roots;
};

type LiveIds = {
  /** Every id present anywhere in the saved component trees. */
  all: Set<string>;
  /** Those belonging to a `data-collection-item`. */
  collectionItems: Set<string>;
};

const collectLiveIds = (pd: ProjectDataLike): LiveIds => {
  const all = new Set<string>();
  const collectionItems = new Set<string>();

  for (const root of componentRoots(pd)) {
    walkComponents(root, (node) => {
      const attributes = node.attributes;
      const id = isPlainRecord(attributes) ? attributes.id : undefined;
      if (typeof id !== "string" || !id) return;
      all.add(id);
      if (node.type === COLLECTION_ITEM_TYPE) collectionItems.add(id);
    });
  }

  return { all, collectionItems };
};

/** Whether `display:none` is the rule's *only* declaration. */
const isDisplayNoneOnly = (style: unknown): boolean =>
  isPlainRecord(style) &&
  Object.keys(style).length === 1 &&
  style.display === "none";

/**
 * Strips the two artifacts above, returning a NEW project object.
 *
 * Deliberately narrow on both counts. A rule is dropped as orphaned only when it
 * names an id that exists nowhere in the saved trees — such a rule cannot match
 * anything, so dropping it changes no rendering. A `display:none` rule is
 * dropped only when that is its *sole* declaration and its target is a
 * `data-collection-item`, so a designer who genuinely hid something keeps it.
 *
 * When the project has no styles or no component trees, the input is returned
 * unchanged rather than rebuilt — the common case for a template that has never
 * been opened in the editor.
 */
export function withoutCollectionArtifacts<T>(projectData: T): T {
  if (!isPlainRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const styles = pd.styles;
  if (!Array.isArray(styles) || !styles.length) return projectData;

  const live = collectLiveIds(pd);
  // No ids anywhere means nothing to compare against — refuse to guess rather
  // than delete every id rule in the project.
  if (!live.all.size) return projectData;

  const kept = styles.filter((rule) => {
    if (!isPlainRecord(rule)) return true;

    const ids = idsTargetedBy(rule as StyleRuleLike);
    if (!ids.length) return true;

    // A rule naming an id that no longer exists can never match.
    if (ids.some((id) => !live.all.has(id))) return false;

    // The repeater's own hidden-template artifact.
    if (
      isDisplayNoneOnly((rule as StyleRuleLike).style) &&
      ids.some((id) => live.collectionItems.has(id))
    ) {
      return false;
    }

    return true;
  });

  if (kept.length === styles.length) return projectData;

  return { ...pd, styles: kept } as T;
}
