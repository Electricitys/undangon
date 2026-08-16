import type {
  Component,
  ComponentDefinition,
  Components,
  Plugin,
} from "grapesjs";
import { BLOCK_CATEGORY_LAYOUT } from "../../blocks/categories";

/**
 * The layout primitive: a grid row whose column count is a trait.
 *
 * ## What this replaces
 *
 * Three blocks — `srg-grid-1`, `srg-grid-2`, `srg-grid-3` — that differed from each
 * other only by `grid-cols-N` and by how many cell `<div>`s they emitted. Three
 * panel tiles for one idea, and no way to change your mind after dropping one
 * except to delete it and drop a different one, losing whatever was inside.
 *
 * ## The number of children is the source of truth
 *
 * `columns` is a **setter and a mirror**, not the state. The authority is
 * `components().length`, and the `grid-cols-N` class is derived from it. That is
 * what makes every path converge on something consistent:
 *
 * - A designer deletes a cell by hand → the listener notices and `columns` follows.
 * - A generator writes `{ type: "srg-comp-columns-1", columns: 3 }` with no
 *   `components` → `init` reconciles up to three cells.
 * - An undo, a paste, a hand-edited class list → the class is recomputed from the
 *   children rather than trusted.
 *
 * The mirror direction is deliberately **unclamped**: a row that somehow has six
 * cells reports `columns: 6` rather than being silently amputated to four. Only
 * the trait clamps, because only the trait is a user asking for a number.
 *
 * ## Old rows keep working, with no migration
 *
 * Documents saved before this existed hold plain `div.srg-layout-row` trees — the
 * HTML parser had already turned each `data-gjs-*` attribute into a real component
 * prop at drop time, so they carry their own `droppable`, `resizable` and `name`.
 * They keep rendering, keep accepting only cells, keep their resize handles, and
 * stay editable as `default` components. The only difference is that an old row has
 * no **Columns** trait and reads "Row" in Layers.
 *
 * There is deliberately **no `isComponent`** to upgrade them in place. `isComponent`
 * runs only in the HTML parser, so it would not touch saved project JSON (already
 * typed objects) while it *would* hijack any `.srg-layout-row` markup somebody
 * pastes — two behaviours for one tree, which is worse than one honest gap.
 *
 * ## Neither `SRG_GROUP_PROP` nor `lockDefinitions`
 *
 * Both belong to the *section* blocks, and both would be actively wrong here.
 *
 * `lockDefinitions` sets exactly the three properties a cell must keep:
 * `draggable`, `removable`, `copyable`. Dragging a cell into another row is a normal
 * layout edit, and deleting a cell is how a designer removes a column.
 *
 * `SRG_GROUP_PROP` is worse in two independent ways. `groupChildren` would render
 * the row as a **leaf** in Layers, hiding every cell and everything inside them —
 * collapsing a section to one row is the feature, collapsing the container you
 * navigate by is just losing the tree. And `PluginGeneral` adds its
 * lock/unlock button to anything with a group boundary above it, where
 * `isSubtreeLocked` reads a cell's `draggable` — the truthy string
 * `".srg-layout-row"` — as "not locked", so the first press would *lock* the cells
 * **persistently**, into the saved document, and onward to anyone who buys the block.
 */

const ROW_CLASS = "srg-layout-row";
const CELL_CLASS = "srg-layout-col";

/** Matches any Tailwind column count, so a stale one can be found without knowing it. */
const GRID_COLS_RE = /^grid-cols-\d+$/;

const MIN_COLUMNS = 1;
const MAX_COLUMNS = 4;
const DEFAULT_COLUMNS = 2;

/** Tailwind ships `grid-cols-1` … `grid-cols-12`; past that the class does not exist. */
const MAX_GRID_COLS = 12;

/**
 * Resize handles. `bc` (bottom-centre) is left unmentioned in the base so it keeps
 * its default of `1` — the row resizes by height only. The cell overrides it to `0`
 * and turns on `cr` instead, so a cell resizes by width only.
 */
const RESIZER_BASE = {
  tl: 0,
  tc: 0,
  tr: 0,
  cl: 0,
  cr: 0,
  bl: 0,
  br: 0,
  minDim: 1,
} as const;

const ROW_RESIZER = { ...RESIZER_BASE };
const CELL_RESIZER = {
  ...RESIZER_BASE,
  cr: 1,
  bc: 0,
  currentUnit: 1,
  step: 0.2,
};

/**
 * A fresh cell.
 *
 * **A function, not a shared constant.** GrapesJS mutates the definition objects it
 * consumes as it builds components from them, so two cells created from one literal
 * would alias each other's attributes.
 *
 * These are **definition objects, never an HTML string** — the rule in CLAUDE.md.
 * A component type's `components` default is instantiated lazily, wherever the
 * component happens to be constructed, and that includes
 * `grapesjs.init({ headless: true })` in `render/render-project-data.ts` where there
 * is no `DOMParser`. The restrictions that used to be `data-gjs-droppable` /
 * `-draggable` / `-resizable` attributes are therefore real props here.
 */
const cellDefinition = (): ComponentDefinition => ({
  tagName: "div",
  name: "Cell",
  // A cell may only live inside a row.
  draggable: `.${ROW_CLASS}`,
  // Explicit rather than inherited: accepting content is the entire job.
  droppable: true,
  resizable: CELL_RESIZER,
  /**
   * No `h-20`. It was here so a freshly dropped cell was tall enough to see and
   * click, which is an **authoring** problem — and it solved it by shipping 80px
   * of phantom height into every published page, on a cell the designer may well
   * have left empty on purpose.
   *
   * `PluginEmptyState` reserves that height in the canvas instead, from
   * `canvasCss`, where it cannot reach a published page. Cells in documents saved
   * before this keep their `h-20`: it was baked into the stored class list at drop
   * time and nothing migrates it.
   */
  attributes: { class: [CELL_CLASS] },
});

const clampColumns = (value: unknown): number => {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return DEFAULT_COLUMNS;
  return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, parsed));
};

/**
 * `changeProp: true` is mandatory. Without it GrapesJS writes the trait to an HTML
 * attribute (`columns="3"`) instead of to the model, so `change:columns` never fires
 * and nothing below ever runs. A `select` hands back its value as a **string**,
 * which is why `clampColumns` goes through `Number`.
 */
const COLUMNS_TRAIT = {
  type: "select",
  name: "columns",
  label: "Columns",
  changeProp: true,
  default: DEFAULT_COLUMNS,
  options: [1, 2, 3, 4].map((count) => ({ id: String(count), name: `${count}` })),
};

/**
 * The row model, with the four helpers this type adds to it.
 *
 * GrapesJS types `addType`'s `model` as a loose object, so `this` inside those
 * methods is only ever `Component` — it has no idea about siblings defined in the
 * same literal. Naming them here is what lets one helper call another without a
 * cast, and it keeps the `__srg` prefix honest as "part of this type's contract",
 * not "any old property".
 */
type ColumnsModel = Component & {
  /**
   * Set while `columns` is being written to *report* the real cell count, as
   * opposed to being written by the trait to *request* one. See
   * `__srgOnColumnsChange` for why the difference has to be visible.
   */
  __srgMirroring?: boolean;
  __srgOnColumnsChange(): void;
  __srgOnCellsChange(): void;
  __srgSyncCells(): void;
  __srgSyncGridClass(): void;
};

export const GjsPluginColumns: Plugin = (editor) => {
  editor.Components.addType("srg-comp-columns-1", {
    model: {
      defaults: {
        name: "Columns",
        columns: DEFAULT_COLUMNS,
        // Only cells may be dropped directly into a row.
        droppable: `.${CELL_CLASS}`,
        resizable: ROW_RESIZER,
        attributes: {
          class: [
            ROW_CLASS,
            "grid",
            `grid-cols-${DEFAULT_COLUMNS}`,
            "gap-2",
            "p-2",
          ],
        },
        components: [cellDefinition(), cellDefinition()],
        traits: ["name", COLUMNS_TRAIT],
      },

      /**
       * `init`, not the type's `updated()` hook.
       *
       * `updated()` fires for **every** changed attribute — `status` on every
       * selection, `components` on every child add or remove, plus `attributes`,
       * `classes`, `traits`. The first line of the body would have to be
       * `if (property !== "columns") return`, at which point it is a hand-rolled
       * `change:columns` with a much larger surface. A scoped listener is what
       * GrapesJS core itself does.
       */
      init(this: ColumnsModel) {
        this.on("change:columns", this.__srgOnColumnsChange);
        // Fires when a designer deletes, duplicates or drags a cell out by hand.
        this.listenTo(
          this.components(),
          "add remove reset",
          this.__srgOnCellsChange,
        );
        // Reconcile once on construction: this is what makes the one-line form
        // `{ type: "srg-comp-columns-1", columns: 3 }` mean three cells, and what
        // re-derives `columns` for a tree loaded from saved JSON.
        this.__srgSyncCells();
        this.__srgSyncGridClass();
      },

      __srgOnColumnsChange(this: ColumnsModel) {
        /**
         * A **mirrored** write is a report of what the children already are, not a
         * request to change them. Reconciling against it would run the count back
         * through `clampColumns`, so a hand-built or pasted six-column row would be
         * cut to four — silently deleting two columns and whatever was inside them,
         * which is exactly the amputation the mirror is supposed to prevent.
         *
         * Only the trait asks for a number, so only the trait reconciles.
         */
        if (this.__srgMirroring) {
          this.__srgSyncGridClass();
          return;
        }
        this.__srgSyncCells();
        this.__srgSyncGridClass();
      },

      __srgOnCellsChange(this: ColumnsModel) {
        const actual = this.components().length;
        // Unclamped on purpose — see the module docblock. The flag is also what
        // terminates the cycle: the `change:columns` this triggers returns without
        // touching `components()`.
        if (this.get("columns") !== actual) {
          this.__srgMirroring = true;
          try {
            this.set("columns", actual);
          } finally {
            this.__srgMirroring = false;
          }
        }
        this.__srgSyncGridClass();
      },

      /** Brings the cell count to `columns`, without ever dropping authored content. */
      __srgSyncCells(this: ColumnsModel) {
        const target = clampColumns(this.get("columns"));
        const cells: Components = this.components();
        if (cells.length === target) return;

        if (cells.length < target) {
          cells.add(
            Array.from({ length: target - cells.length }, () =>
              cellDefinition(),
            ) as never,
          );
          return;
        }

        const keeper = cells.at(target - 1);
        // Snapshot before removing: the loop would otherwise mutate the collection
        // it is walking.
        const surplus = cells.models.slice(target);

        for (const cell of surplus) {
          const inner = [...cell.components().models];
          /**
           * Re-parent rather than delete. Turning four columns back into two must
           * not silently bin whatever the designer put in columns three and four.
           *
           * `append` removes each model from its old collection first, so component
           * **identity survives** — and with it the component id that any style rule
           * the designer wrote is keyed on. Cloning through `toJSON()` would orphan
           * every one of those rules.
           */
          if (inner.length) keeper?.append(inner as never);
          cell.remove();
        }
      },

      /**
       * Derives `grid-cols-N` from the real cell count.
       *
       * Matches stale classes by pattern rather than removing `grid-cols-${previous}`:
       * the previous value is unreliable across an undo, a paste, or a hand-edited
       * class list, and a row carrying two `grid-cols-*` at once is a bug you cannot
       * see in the Style Manager.
       *
       * No Tailwind safelist is needed for `grid-cols-4`. The canvas runs the browser
       * JIT, and a published page compiles its utilities from the classes actually
       * present in the rendered HTML at request time (`tailwind-runtime.ts`).
       */
      __srgSyncGridClass(this: ColumnsModel) {
        const count = Math.min(
          this.components().length || MIN_COLUMNS,
          MAX_GRID_COLS,
        );
        const next = `grid-cols-${count}`;
        const stale = this.getClasses().filter(
          (name: string) => GRID_COLS_RE.test(name) && name !== next,
        );

        if (stale.length) this.removeClass(stale);
        if (!this.getClasses().includes(next)) this.addClass(next);
      },
    },
  });

  editor.BlockManager.add("srg-columns-1", {
    category: BLOCK_CATEGORY_LAYOUT,
    label: "Columns",
    select: true,
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h8V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM13 20h8V4h-8v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1Z"/></svg>`,
    content: { type: "srg-comp-columns-1" },
  });
};
