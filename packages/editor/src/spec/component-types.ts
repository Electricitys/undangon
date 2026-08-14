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
 * `srg-comp-columns-1` is the exception in kind — a layout primitive rather than a
 * section — but it belongs here for the same reason: its `init` reconciles cells
 * against the `columns` prop, so `{ "type": "srg-comp-columns-1", "columns": 3 }`
 * renders three cells only where the type is registered. That is why it is absent
 * from `RUNTIME_BLOCK_FOR_ROLE` below: it satisfies no section role.
 */
export const RUNTIME_BLOCK_TYPES = [
  "srg-comp-cover-1",
  "srg-comp-rsvp-1",
  "srg-comp-wishes-1",
  "srg-comp-gift-1",
  "srg-comp-gift-account-1",
  "srg-comp-columns-1",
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
 * Deliberately partial: every other role is presentational and gets generated.
 */
export const RUNTIME_BLOCK_FOR_ROLE: Readonly<
  Record<string, (typeof RUNTIME_BLOCK_TYPES)[number]>
> = {
  cover: "srg-comp-cover-1",
  rsvp: "srg-comp-rsvp-1",
  wishes: "srg-comp-wishes-1",
  gift: "srg-comp-gift-1",
};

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
