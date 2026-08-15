import type { Component, Plugin } from "grapesjs";
import { BLOCK_CATEGORY_LAYOUT } from "../../blocks/categories";
import {
  clampRepeatCount,
  MAX_REPEAT,
  repeatCountPath,
} from "../../data-sources/repeat-counts";
import {
  COLLECTION_SOURCE_TRAIT,
  DATA_COLLECTION_TYPE,
  REPEAT_COMPONENT_TYPE,
  repeatItemDefinition,
} from "../../blocks/collection-item";

import { REPEAT_ITEM_CLASS } from "../ContentFields/repeat-blocks";

/**
 * *Repeat* — one item, rendered N times, as a layout primitive.
 *
 * ## What it is, against the two things it is not
 *
 * - **`Repeat: <field>`** (the Content category) iterates a customer's repeater field.
 *   Its row count is their data. This one's is a trait.
 * - **Columns** gives N **independent** cells you fill separately. This gives N copies
 *   of *one* item — edit the template once and every copy follows, because the rendered
 *   rows are symbol instances of it (`firstChild.clone({ symbol: true, symbolInv: true })`,
 *   done by GrapesJS itself). That is the whole point, and it is why this is not just
 *   Columns with a different label.
 *
 * For a row of five identical markers, a three-up card grid, a decorative strip — the
 * things a designer currently has to build by copy-pasting and then re-edit five times.
 *
 ## Two modes, and the source trait that switches between them
 *
 * **Layout** (the default) repeats a fixed number of times, from the `count` trait.
 * **Bound** repeats over a customer's repeater content field, exactly as
 * `Repeat: <label>` does — so this block is the *base* of a repeater, not a separate
 * thing: drop it, style the item, then point it at a field when one exists.
 *
 * Binding the item's children to columns needs no work here. `collectEnclosingRepeats`
 * in the binding picker already walks ancestors for a collection, resolves its
 * `dataSource.path` to a content field, and offers that field's columns as
 * `currentItem` bindings. It only had to learn that this type counts as a collection.
 *
 * `repeat-blocks.ts` once rejected "one generic Repeater plus a field-select trait", and
 * the objection was sound at the time: a **free-text** field name renders empty on a typo,
 * with no error anywhere. What makes it safe here is that the trait is a `select`
 * populated from the declared repeater fields — a name that does not exist cannot be
 * chosen. It is still not a replacement for the per-field `Repeat:` entries, which arrive
 * with their columns already bound; this one starts blank and is bound by hand.
 *
 * ## How the count works, and why it writes `dataResolver`
 *
 * A `data-collection` renders one row per element of `em.DataSources.getValue(path)` and
 * has no other channel — a literal array is read for a `.path`, finds none, and yields
 * nothing. So the count trait **repoints the path** at
 * `repeat.counts.n<count>` (see `data-sources/repeat-counts.ts`), and GrapesJS's own
 * `change:dataResolver` listener rebuilds the rows.
 *
 * ⚠️ It must never touch `components()`. Children are the collection's to own — that is
 * the one real disanalogy with the `Columns` trait, which *does* reconcile children, and
 * copying that pattern here would fight `rebuildChildrenFromCollection` on every change.
 *
 * ## What `extend: "data-collection"` buys
 *
 * All of it, and none of it is worth re-implementing:
 *
 * - `droppable: false` forced in the constructor — which is exactly why the block ships
 *   with its item pre-populated, since the real drop target is the item, not the
 *   collection.
 * - `toJSON` emits **only** `firstChild`, so the N rendered rows never persist and the
 *   saved document is one template plus a number.
 * - Rows are set `locked: true, layerable: false`, so Layers shows one item rather than N.
 *
 * ## The item cannot be deleted or dragged out
 *
 * There is exactly one, and losing it is fatal: `rebuildChildrenFromCollection` early-returns
 * when `totalItems === children`, so a collection with neither never self-heals, and a save
 * in that state emits `components: [undefined]`. See `repeatItemDefinition` for the three
 * props and `blocks/lock.ts` for the half of it that is not a definition.
 */

/** The layout mode's marker: no content field chosen. */
export const REPEAT_SOURCE_NONE = "";

/** The `collectionId` a layout-mode repeat carries. Never a content field's name. */
export const REPEAT_LAYOUT_COLLECTION_ID = "srg-repeat";

/**
 * The data-source binding, through the **same picker every other binding uses**.
 *
 * `canRef` is what puts the bind button beside the label; `bindOnly` makes the input
 * read-only, so the picker is the only way to set it. Together they answer the objection
 * `repeat-blocks.ts` raised against a generic repeater control — an unresolvable field
 * name renders **empty with no error anywhere**, so it must not be typeable — without
 * inventing a second affordance that could only ever list content fields.
 *
 * The picker offers real data-source paths, so this also binds to a source that is not
 * `content` at all, which a bespoke dropdown never could.
 */
const SOURCE_TRAIT = {
  type: "text",
  name: COLLECTION_SOURCE_TRAIT,
  label: "Repeat over",
  changeProp: true,
  canRef: true,
  bindOnly: true,
  default: REPEAT_SOURCE_NONE,
};

const COUNT_TRAIT = {
  type: "number",
  name: "count",
  // Named for what it does *and* when: once a source is chosen the row count comes from
  // the customer's data and this is ignored. Traits cannot be shown conditionally, so
  // the label carries the caveat.
  label: "Copies (layout mode)",
  // Mandatory. Without it GrapesJS writes the value to an HTML attribute instead of the
  // model, so `change:count` never fires and the trait does nothing at all.
  changeProp: true,
  default: 3,
  min: 1,
  max: MAX_REPEAT,
  step: 1,
};

const DEFAULT_COUNT = 3;

/** The model, plus the helpers this type adds — see `Columns` for the same idiom. */
type RepeatModel = Component & {
  __srgSyncCount(): void;
  __srgSyncSource(): void;
  __srgOnResolverChange(): void;
  __srgRebindDescendants(from: string, to: string): void;
};

/** A resolver as it sits on a `content` or `src` prop. */
type Resolver = { type?: string; collectionId?: string; [key: string]: unknown };

const isResolver = (value: unknown): value is Resolver =>
  !!value && typeof value === "object" && (value as Resolver).type === "data-variable";

export const GjsPluginRepeat: Plugin = (editor) => {
  editor.Components.addType(REPEAT_COMPONENT_TYPE, {
    extend: DATA_COLLECTION_TYPE,
    model: {
      defaults: {
        name: "Repeat",
        count: DEFAULT_COUNT,
        attributes: {
          class: ["srg-repeat-layout", "flex", "flex-col", "gap-2"],
        },
        source: REPEAT_SOURCE_NONE,
        dataResolver: {
          collectionId: REPEAT_LAYOUT_COLLECTION_ID,
          dataSource: {
            type: "data-variable",
            path: repeatCountPath(DEFAULT_COUNT),
          },
        },
        // Exactly one, pre-populated. The collection forces `droppable: false` on itself,
        // so a block that shipped empty could never have anything dropped into it.
        components: [
          repeatItemDefinition(
            [
              {
                tagName: "div",
                type: "text",
                name: "Item content",
                attributes: {
                  class: "p-4 rounded-lg border text-sm text-center",
                },
                components: [{ type: "textnode", content: "Item" }],
              },
            ],
            { attributes: { class: [REPEAT_ITEM_CLASS] } },
          ),
        ],
        traits: ["name", SOURCE_TRAIT, COUNT_TRAIT],
      },

      init(this: RepeatModel) {
        this.on("change:count", this.__srgSyncCount);
        this.on("change:source", this.__srgSyncSource);
        this.on("change:dataResolver", this.__srgOnResolverChange);
        // Reconcile once on construction, so the one-line forms
        // `{ type: "srg-comp-repeat-1", count: 5 }` and `{ …, source: "gallery" }`
        // both mean what they look like.
        this.__srgSyncSource();
      },

      /**
       * Back to layout mode when the binding is cleared.
       *
       * The *bound* direction is deliberately not handled here: the binding picker's
       * `applyCollectionBinding` is the single writer of `dataResolver`, so this must not
       * also compute a path. An earlier version did, by assuming `content.values.<source>`
       * — which silently mangled any binding to a source that was not `content`.
       */
      __srgSyncSource(this: RepeatModel) {
        if (this.get("source")) return;
        this.__srgSyncCount();
      },

      /**
       * Carries column bindings across a change of source.
       *
       * Driven off `change:dataResolver` rather than `change:source`, because the picker
       * writes both and the resolver is where the old and new `collectionId` can actually
       * be compared — Backbone's `previous()` gives the outgoing value for free.
       */
      __srgOnResolverChange(this: RepeatModel) {
        const before = (
          this.previous("dataResolver") as { collectionId?: string } | undefined
        )?.collectionId;
        const after = (
          this.get("dataResolver") as { collectionId?: string } | undefined
        )?.collectionId;

        if (!before || !after || before === after) return;
        this.__srgRebindDescendants(before, after);
      },

      /**
       * Rewrites `collectionId` on every descendant resolver that named the old collection.
       *
       * Scoped to the `content` and `src` **props**, which is exactly where the binding
       * picker writes (`BindableTrait` is those two and nothing else). Attribute resolvers
       * are left alone: only the Agenda block uses them, and it is not a plain Repeat.
       *
       * A column the new field does not declare still resolves to **empty, never a
       * literal** — the universal behaviour of an unresolvable binding, not a new failure
       * mode. Rewriting the id is what makes the common case (two galleries both with a
       * `photo` column) survive; it cannot invent columns, and nothing here pretends to.
       */
      __srgRebindDescendants(this: RepeatModel, from: string, to: string) {
        const visit = (component: Component) => {
          /**
           * ⚠️ **`get("content")` returns the resolved *value*, not the resolver.**
           *
           * The watchers keep the resolver and hand the prop its current output, so a
           * naive `get`/`set` round trip reads a string, fails the `data-variable` check,
           * and rewrites nothing — silently. `getValueOrResolver("props")` is the public,
           * typed way back to the definition; the docs call it out as preferable to the
           * `__data_values` reach-in an older hook uses.
           */
          const resolvers = component.dataResolverWatchers.getValueOrResolver(
            "props",
          ) as Record<string, unknown> | undefined;

          for (const key of ["content", "src"] as const) {
            const value = resolvers?.[key];
            if (isResolver(value) && value.collectionId === from) {
              component.set(key, { ...value, collectionId: to } as never);
            }
          }
          component.components().forEach(visit);
        };

        this.components().forEach(visit);
      },

      __srgSyncCount(this: RepeatModel) {
        // Bound to a content field: the row count is the customer's data, and repointing
        // the path here would silently undo their choice.
        if (this.get("source")) return;

        const count = clampRepeatCount(this.get("count"));

        // Write the *clamped* value back so the trait input and the rendered row count
        // cannot disagree — a designer typing 99 sees 12, not 99 over twelve rows.
        if (this.get("count") !== count) this.set("count", count);

        const resolver = this.get("dataResolver") as
          | { dataSource?: { path?: string } }
          | undefined;
        const path = repeatCountPath(count);
        if (resolver?.dataSource?.path === path) return;

        // `set`, never a mutation: GrapesJS listens on `change:dataResolver` to rebuild,
        // and an in-place edit fires nothing.
        this.set("dataResolver", {
          collectionId: REPEAT_LAYOUT_COLLECTION_ID,
          dataSource: { type: "data-variable", path },
        });
      },
    },
  });

  editor.BlockManager.add("srg-repeat-1", {
    category: BLOCK_CATEGORY_LAYOUT,
    label: "Repeat",
    select: true,
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 7h10v3l4-4-4-4v3H5v6h2V7Zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4Z"/></svg>`,
    content: { type: REPEAT_COMPONENT_TYPE },
  });
};
