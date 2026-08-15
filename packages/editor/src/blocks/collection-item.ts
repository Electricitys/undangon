/**
 * The one shape every repeater's template item must have.
 *
 * ## Why this is its own module
 *
 * There are three repeaters — the content-field one, the gallery's composed one, and the
 * plain layout `Repeat` block — and they live in two plugin directories that must not
 * import each other. `plugins/ContentFields/repeat-blocks.ts` builds the collection nodes
 * (it owns `repeatVariable` and the content-field imports); `plugins/Repeat` and
 * `plugins/Gallery` consume them. A builder living in any one of those makes a cycle with
 * at least one of the others.
 *
 * It sits in `blocks/` beside `lock.ts` on purpose: that file holds the *other* half of
 * the same guarantee, and both are pure — no runtime GrapesJS import — so the API can
 * pull them in without dragging a browser library onto the server.
 *
 * ## What the item is protecting against
 *
 * A `data-collection` holds **exactly one** `data-collection-item`. Every rendered row is
 * a throwaway clone of it, and `toJSON` serializes only that first child. Lose it and the
 * block is dead, permanently: `rebuildChildrenFromCollection` early-returns when
 * `totalItems === children.length`, so a collection with zero of both never self-heals,
 * and a save in that state emits `components: [undefined]`.
 */

/** GrapesJS core types, registered by `DomComponents` itself — no plugin needed. */
export const DATA_COLLECTION_TYPE = "data-collection";
export const DATA_COLLECTION_ITEM_TYPE = "data-collection-item";

/**
 * The plain Repeat block's type, which `extend`s `data-collection`.
 *
 * The id lives here rather than in the plugin because three modules outside that plugin
 * have to recognise it — the fragment serializer, the binding picker, and the
 * content-field sync — and a string literal copied into each is exactly the drift this
 * file exists to prevent. The plugin imports it back.
 */
export const REPEAT_COMPONENT_TYPE = "srg-comp-repeat-1";

/**
 * Everything that behaves like a repeater.
 *
 * **Read this before comparing `type === "data-collection"` anywhere.** `srg-comp-repeat-1`
 * extends that type, so a string equality check sees it as something else entirely — which
 * silently made it sellable, and silently hid it from the column binding picker, until both
 * were switched to this set. If a third repeat type ever appears, adding it here is the
 * whole change.
 */
export const COLLECTION_TYPES: ReadonlySet<string> = new Set([
  DATA_COLLECTION_TYPE,
  REPEAT_COMPONENT_TYPE,
]);

/**
 * The trait name a repeater exposes for its data source.
 *
 * Here rather than beside the binding hook because that hook is a **client** module —
 * it uses `useState`/`useEffect` — and the Repeat plugin runs on the *server* render
 * path. Importing the constant from there pulled React hooks into a Server Component and
 * 500'd every published page carrying the block. This file is pure, which is the whole
 * reason it exists.
 */
export const COLLECTION_SOURCE_TRAIT = "source";

/** Whether a live component is a repeater of any kind. */
export const isCollection = (component: unknown): boolean => {
  const get = (component as { get?: (key: string) => unknown } | null)?.get;
  return typeof get === "function"
    ? COLLECTION_TYPES.has(String(get.call(component, "type")))
    : false;
};

/**
 * A template item that cannot be deleted, dragged out, or duplicated.
 *
 * `removable` and `draggable` restate a GrapesJS default deliberately —
 * `ComponentDataOutput.defaults` already sets both to `false`, but leaning silently on an
 * undocumented library default is exactly how this drifted: nothing in the repo said the
 * protection existed, so nothing noticed it was incomplete.
 *
 * **`copyable` is the genuine gap.** It is *not* in those defaults and inherits `true`, so
 * an item could be duplicated into a second child that the collection silently ignores
 * past index 0 — a copy that looks placed and renders nothing.
 *
 * ⚠️ `draggable: false`, deliberately **not** a selector such as
 * `'[data-gjs-type=data-collection]'`. A selector would read as "may only live inside a
 * collection" and GrapesJS does match it against the prospective parent — but any
 * *truthy* `draggable` re-enables the `tlb-move` toolbar button, and `isSubtreeLocked`
 * tests `draggable === false`, so a selector would make a locked subtree report itself
 * unlocked and the first press of the lock button would *lock* instead of unlock. With
 * exactly one item per collection, "move within" means nothing anyway.
 *
 * The other half of this guarantee is in `lock.ts`: `setSubtreeLocked` must never hand
 * these props back, or the block-lock button undoes all three in one click.
 */
export const repeatItemDefinition = (
  children: Record<string, unknown>[] = [],
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  type: DATA_COLLECTION_ITEM_TYPE,
  removable: false,
  draggable: false,
  copyable: false,
  ...extra,
  components: children,
});

/** Whether a node is a collection's template item, by GrapesJS type. */
export const isCollectionItem = (component: unknown): boolean => {
  const get = (component as { get?: (key: string) => unknown } | null)?.get;
  return typeof get === "function"
    ? get.call(component, "type") === DATA_COLLECTION_ITEM_TYPE
    : false;
};
