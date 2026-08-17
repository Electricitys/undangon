/**
 * Which component types actually survive to a published page.
 *
 * A GrapesJS component type exists only if some plugin registered it, and a
 * plugin's `environments` gate *where* its init runs. `UNDANGON_RUNTIME_PLUGINS`
 * is the complete list that runs at render time; everything else — the Blocks
 * panel, Layers, DataSources, the asset manager — is editor-only.
 *
 * So a type outside this list does not error on the published page. It
 * **silently degrades to a bare div**: the node is still in the tree, GrapesJS
 * cannot find its definition, and the styling, the traits and the script all
 * vanish. That is a worse failure than a crash, because nothing surfaces it.
 *
 * This is the allowlist a generator is validated against. It is deliberately
 * *not* enforced on the editor's save path: a designer may legitimately be
 * running a plugin this package has never heard of, and rejecting their save
 * would be a regression. A generator has no such excuse — it emits from a closed
 * vocabulary or not at all.
 */

/**
 * GrapesJS core types. Registered by the library itself, so always present —
 * including the `data-*` family, which needs no plugin of ours.
 */
export const BUILTIN_COMPONENT_TYPES = [
  /** The page root. One per frame; never emitted as a child. */
  "wrapper",
  /** Any element that holds editable text. */
  "text",
  /** A run of literal text. Only ever a child of `text`. */
  "textnode",
  "image",
  "video",
  "link",
  "map",
  /**
   * The data-source types, also core — `DomComponents` registers them in its own
   * constructor, so they are present with zero plugins loaded (verified against a
   * headless `grapesjs.init({ plugins: [] })`).
   *
   * `data-collection` is the repeater: it renders its single
   * `data-collection-item` child once per row of the array it points at.
   * `data-variable` is a variable rendered as its own element, rather than
   * resolved into another component's prop.
   */
  "data-collection",
  "data-collection-item",
  "data-variable",
] as const;

/**
 * Undangon's own runtime types — everything in `UNDANGON_RUNTIME_PLUGINS` that
 * registers a component type and opts into `production`.
 *
 * Most are **one-line references**: `{ "type": "srg-comp-gift-1" }` yields the
 * whole gift section, locked, with its traits and defaults. Nothing needs to know
 * their internals, and nothing should try to author them by hand.
 *
 * Five are exceptions in kind. `srg-comp-columns-1`, `srg-comp-repeat-1` and
 * `srg-comp-snap-1` are layout primitives rather than sections, and belong here for the
 * same reason as the rest: each one's `init` reconciles its children against a prop, so
 * `{ "type": "srg-comp-columns-1", "columns": 3 }` renders three cells,
 * `{ "type": "srg-comp-repeat-1", "count": 5 }` five rows, and
 * `{ "type": "srg-comp-snap-1", "panels": 5 }` five snap panels — only where the type is
 * registered. `srg-comp-snap-panel-1` is that last one's child, the way
 * `srg-comp-gift-account-1` is the gift section's. `srg-comp-share-1` is a section but
 * satisfies no `blocks.role`. `srg-comp-loader-1` is a section but satisfies no role
 * either — a splash is not part of the invitation's reading order. `srg-comp-lottie-1`
 * is a *primitive* like an image: a piece of artwork placed inside a section, not a
 * section of its own. All seven are therefore absent from `RUNTIME_BLOCK_FOR_ROLE`
 * below — see the note under it.
 */
export const RUNTIME_BLOCK_TYPES = [
  "srg-comp-cover-1",
  "srg-comp-rsvp-1",
  "srg-comp-wishes-1",
  "srg-comp-gift-1",
  "srg-comp-gift-account-1",
  "srg-comp-countdown-1",
  "srg-comp-agenda-1",
  "srg-comp-gallery-1",
  "srg-comp-location-1",
  "srg-comp-share-1",
  "srg-comp-columns-1",
  "srg-comp-repeat-1",
  "srg-comp-snap-1",
  "srg-comp-snap-panel-1",
  "srg-comp-loader-1",
  "srg-comp-lottie-1",
] as const;

/**
 * Which section roles are satisfied by a runtime block rather than by generated
 * markup.
 *
 * Keyed by `blocks.role` — the taxonomy the marketplace already uses
 * (`BLOCK_ROLES` in the API, `BLOCK_ROLE_LABELS` in the panel) — so a generator's
 * section plan and a designer's block library speak one vocabulary instead of two.
 *
 * A role in this map must **never** be authored as markup. `{ "type":
 * "srg-comp-gift-1" }` yields the whole gift section already styled, locked, and
 * wired to its endpoints; a generated imitation would be a dead form.
 *
 * The four that were added later are here because markup cannot express them either: a
 * countdown needs a ticking `script`, an agenda and a gallery need customer-owned rows
 * from a repeater — which the generator's own schema cannot even declare — and a
 * location's address has to be bindable, which core `map` makes impossible.
 *
 * ⚠️ **Adding a role here is not a one-line change.** A runtime block is placed as a
 * one-line type reference, so nothing in the pipeline discovers which content fields it
 * needs; `RESERVED_FIELDS_FOR_TYPE` in `spec/assemble.ts` is what guarantees they exist.
 * Grow one without the other and every generated template ships a dead section.
 *
 * Still deliberately partial: the remaining roles — hero, story, quote, footer, divider,
 * header, other — are presentational and get generated.
 */
export const RUNTIME_BLOCK_FOR_ROLE: Readonly<
  Record<string, (typeof RUNTIME_BLOCK_TYPES)[number]>
> = {
  cover: "srg-comp-cover-1",
  rsvp: "srg-comp-rsvp-1",
  wishes: "srg-comp-wishes-1",
  gift: "srg-comp-gift-1",
  countdown: "srg-comp-countdown-1",
  agenda: "srg-comp-agenda-1",
  gallery: "srg-comp-gallery-1",
  location: "srg-comp-location-1",
};

/**
 * Eight runtime types satisfy **no** section role, each for its own reason:
 *
 * - `srg-comp-columns-1`, `srg-comp-repeat-1`, `srg-comp-snap-1` — layout primitives,
 *   not sections.
 * - `srg-comp-lottie-1` — a content primitive, like an image. It is placed *inside* a
 *   section, and which section is a design decision no role can express.
 * - `srg-comp-gift-account-1`, `srg-comp-snap-panel-1` — nested children of the gift
 *   section and the snap deck respectively.
 * - `srg-comp-loader-1` — a section, but not one in the invitation's reading order: it
 *   covers the page rather than appearing in it, and there is at most one per document.
 *   A generator that wanted one would place it by type, not by role.
 * - `srg-comp-share-1` — it would have to claim `other`, and `other` is a **catch-all**:
 *   mapping it would forbid a generator from ever authoring *any* other-role section as
 *   markup, which is a strictly wrong claim. `BLOCK_ROLES` has no `share` value, and
 *   adding one costs a Postgres enum migration plus the versioned `_blocks_v` mirror —
 *   worth folding into a migration cut for another reason rather than one of its own.
 *   Until then a generator cannot place a share section by role. → `docs/RISKS.md`
 */

/** The runtime block for a section role, or `null` if it is presentational. */
export const runtimeBlockForRole = (
  role: string,
): (typeof RUNTIME_BLOCK_TYPES)[number] | null =>
  RUNTIME_BLOCK_FOR_ROLE[role] ?? null;

export type RenderableComponentType =
  | (typeof BUILTIN_COMPONENT_TYPES)[number]
  | (typeof RUNTIME_BLOCK_TYPES)[number];

/** Everything that renders in `production`. */
export const RENDERABLE_COMPONENT_TYPES: readonly RenderableComponentType[] = [
  ...BUILTIN_COMPONENT_TYPES,
  ...RUNTIME_BLOCK_TYPES,
];

const RENDERABLE = new Set<string>(RENDERABLE_COMPONENT_TYPES);

/**
 * Whether a node's `type` renders.
 *
 * **An absent `type` is valid** and is the common case: a plain
 * `{ tagName: "div" }` gets GrapesJS's `default` type, which is a real,
 * always-registered component. Treating "no type" as a violation would reject
 * almost every node in a well-formed tree.
 */
export const isRenderableComponentType = (type: unknown): boolean =>
  type === undefined || type === null || type === "default"
    ? true
    : typeof type === "string" && RENDERABLE.has(type);

/** Where an unrenderable type was found, and what it was. */
export type UnrenderableType = { path: string; type: string };

type NodeLike = { type?: unknown; components?: unknown; [key: string]: unknown };

const walk = (
  node: unknown,
  path: string,
  found: UnrenderableType[],
): void => {
  if (!node || typeof node !== "object") return;

  if (Array.isArray(node)) {
    node.forEach((child, index) => walk(child, `${path}[${index}]`, found));
    return;
  }

  const candidate = node as NodeLike;
  if (!isRenderableComponentType(candidate.type)) {
    found.push({ path, type: String(candidate.type) });
  }
  if (candidate.components) {
    walk(candidate.components, `${path}.components`, found);
  }
};

/**
 * Every component in a project whose type would not render, with its path.
 *
 * Returns a list rather than throwing, because a generator wants to repair all of
 * them in one pass rather than one per round-trip. Walks both page shapes for the
 * same reason `assertNoHtmlStringsInPages` does — GrapesJS accepts either.
 */
export const findUnrenderableTypes = (pages: unknown): UnrenderableType[] => {
  const found: UnrenderableType[] = [];
  if (!Array.isArray(pages)) return found;

  pages.forEach((page, index) => {
    if (!page || typeof page !== "object") return;
    const node = page as { component?: unknown; frames?: unknown };
    const at = `pages[${index}]`;

    if (node.component) walk(node.component, `${at}.component`, found);

    if (Array.isArray(node.frames)) {
      node.frames.forEach((frame, frameIndex) => {
        if (!frame || typeof frame !== "object") return;
        walk(
          (frame as { component?: unknown }).component,
          `${at}.frames[${frameIndex}].component`,
          found,
        );
      });
    }
  });

  return found;
};
