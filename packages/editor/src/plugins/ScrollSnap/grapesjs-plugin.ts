import type {
  Component,
  ComponentDefinition,
  Components,
  Plugin,
} from "grapesjs";
import { BLOCK_CATEGORY_LAYOUT } from "../../blocks/categories";
import {
  clampHeightPx,
  clampPanels,
  DEFAULT_HEIGHT_PX,
  DEFAULT_PANELS,
  MAX_PANELS,
  MIN_PANELS,
  PANEL_CLASS,
  PANEL_PERMANENT_CLASSES,
  PORT_CLASS,
  PORT_PERMANENT_CLASSES,
  panelDiffFromPort,
  panelDiffOwn,
  portDiff,
  type ClassDiff,
  type SnapAlign,
  type SnapState,
} from "./classes";

/**
 * The snap deck: a self-contained scroll port whose panels snap into place.
 *
 * ## One block, two shapes
 *
 * Dropped as the only top-level block with `snapHeight: "viewport"`, the port is
 * exactly the visible viewport and the whole invitation becomes a full-screen
 * deck — one flick per section, the dominant format for a digital invitation.
 * Dropped mid-page with `snapHeight: "fixed"`, the same type is a snap carousel
 * inside an ordinary scrolling page. `axis` covers vertical and horizontal.
 *
 * The alternative — a page-level "snap mode" that turned every top-level section
 * into a panel — would have needed `html, body { height: 100%; overflow: hidden }`
 * on the published page. That is impossible here without collateral: the rendered
 * markup is injected into a `<div data-env>` **inside** a Next page
 * (`render-public-project.tsx`), not into `<body>`, so the rules would have to leak
 * out of the invitation and into the public layout that every legal page and the
 * watermark share. See ADR 0017.
 *
 * ## It is only classes
 *
 * There is **no runtime JS on the published page** — no serialized function, no
 * observer, no failsafe. `scroll-snap-type` and `scroll-snap-align` are CSS, and
 * the classes compile through the same server-side Tailwind pass every other
 * design does (`tailwind-runtime.ts`). The product's core artefact is a wedding
 * invitation opened on a phone on mobile data; a deck that works with JS disabled
 * and adds zero bytes of script is worth more than one with configurable easing.
 *
 * That is also the whole reason this plugin can be small: the interesting code is
 * the class arithmetic in `classes.ts` and the canvas neutralisation in
 * `scroll-snap-css.ts`.
 *
 * ## Two known gaps, stated rather than papered over
 *
 * - **A horizontal deck cannot be scrolled by a vertical mouse wheel** without JS,
 *   and JS is the thing being avoided. Accepted: `deviceManager.default` is
 *   `mobile-small` and the artefact is opened on a phone, where a swipe is the
 *   gesture.
 * - **A `view`-triggered animation inside a `fixed` carousel may never play.** The
 *   animation runtime's `IntersectionObserver` correctly honours the nested scroll
 *   port's clipping, and `play()` is one-shot — so an element on panel 4 that the
 *   guest never swipes to stays `pending`, which means invisible. The 3-second
 *   failsafe does not cover it (it only fires when `start()` never ran). Inside a
 *   carousel, `load` is the correct trigger. → `docs/RISKS.md`
 *
 * ## Neither `SRG_GROUP_PROP` nor `lockDefinitions`
 *
 * The reasoning in `Columns/grapesjs-plugin.ts:49-65` applies verbatim, and if
 * anything more strongly. `lockDefinitions` pins `draggable`, `removable` and
 * `copyable` — but **reordering panels is the primary edit** on a deck, and
 * deleting one is how you shorten it. `SRG_GROUP_PROP` sets `groupChildren`, which
 * renders the port as a **leaf** in Layers and hides every panel; for a deck the
 * Layers tree *is* the navigation. It would also hand `PluginGeneral` a lock
 * button whose `isSubtreeLocked` reads a panel's truthy-string `draggable` as
 * "not locked", so the first press would lock the panels persistently into the
 * saved document.
 */

export const SNAP_TYPE = "srg-comp-snap-1";
export const SNAP_PANEL_TYPE = "srg-comp-snap-panel-1";

/**
 * A fresh panel.
 *
 * **A function, not a shared constant.** GrapesJS mutates the definition objects
 * it consumes as it builds components from them, so two panels created from one
 * literal would alias each other's `attributes` — and a class added to panel one
 * would appear on panel two.
 *
 * These are **definition objects, never an HTML string** (CLAUDE.md). A type's
 * `components` default is instantiated wherever the component is constructed, and
 * that includes `grapesjs.init({ headless: true })` in `render-project-data.ts`,
 * where there is no `DOMParser` to parse a string with.
 */
const panelDefinition = (): ComponentDefinition => ({
  type: SNAP_PANEL_TYPE,
});

const applyDiff = (component: Component, diff: ClassDiff): void => {
  if (diff.remove.length) component.removeClass(diff.remove);
  if (diff.add.length) component.addClass(diff.add);
};

/**
 * `changeProp: true` is mandatory on every trait that drives a class. Without it
 * GrapesJS writes the trait to an HTML attribute (`axis="x"`) instead of to the
 * model, so `change:axis` never fires and nothing below ever runs.
 */
const AXIS_TRAIT = {
  type: "select",
  name: "axis",
  label: "Direction",
  changeProp: true,
  default: "y",
  options: [
    { id: "y", name: "Vertical" },
    { id: "x", name: "Horizontal" },
  ],
};

/**
 * Not called `height`: that collides with the Style Manager's own height property
 * in the designer's head, and this trait chooses a *strategy* rather than a value.
 */
const SNAP_HEIGHT_TRAIT = {
  type: "select",
  name: "snapHeight",
  label: "Panel size",
  changeProp: true,
  default: "viewport",
  options: [
    { id: "viewport", name: "Full screen" },
    { id: "fixed", name: "Fixed height" },
  ],
};

/**
 * A text field, because only `select`, `color`, `checkbox` and `button` render as
 * anything other than an `Input` (`TraitManager/trait-property-field.tsx`). A
 * number in a text box is the honest option; `clampHeightPx` is what makes it safe.
 */
const HEIGHT_PX_TRAIT = {
  type: "text",
  name: "heightPx",
  label: "Height (px)",
  changeProp: true,
  default: DEFAULT_HEIGHT_PX,
};

const PANELS_TRAIT = {
  type: "select",
  name: "panels",
  label: "Panels",
  changeProp: true,
  default: DEFAULT_PANELS,
  options: Array.from({ length: MAX_PANELS - MIN_PANELS + 1 }, (_, index) => {
    const count = MIN_PANELS + index;
    return { id: String(count), name: `${count}` };
  }),
};

const STRICTNESS_TRAIT = {
  type: "select",
  name: "strictness",
  label: "Snapping",
  changeProp: true,
  default: "mandatory",
  options: [
    { id: "mandatory", name: "Always snap" },
    { id: "proximity", name: "Snap when close" },
  ],
};

const STOP_ALWAYS_TRAIT = {
  type: "checkbox",
  name: "stopAlways",
  label: "One panel per swipe",
  changeProp: true,
  default: true,
};

const HIDE_SCROLLBAR_TRAIT = {
  type: "checkbox",
  name: "hideScrollbar",
  label: "Hide scrollbar",
  changeProp: true,
  default: true,
};

/**
 * The one trait here that deliberately has **no** `changeProp`, because it must
 * become a real `aria-label` attribute on the published page rather than a model
 * prop. Sitting in the same list as seven that do is the clearest statement of the
 * rule; `scroll-snap.test.ts` asserts both halves.
 *
 * There is deliberately no `tabindex="0"` to go with it. Every current engine
 * makes an `overflow: auto` region keyboard-focusable on its own, and a hard
 * `tabindex` would put an unlabelled tab stop in front of every deck.
 */
const ARIA_LABEL_TRAIT = {
  type: "text",
  name: "aria-label",
  label: "Screen-reader label",
  placeholder: "e.g. Invitation sections",
};

const ALIGN_TRAIT = {
  type: "select",
  name: "align",
  label: "Snap to",
  changeProp: true,
  default: "start",
  options: [
    { id: "start", name: "Top / left" },
    { id: "center", name: "Centre" },
    { id: "end", name: "Bottom / right" },
  ],
};

type SnapModel = Component & {
  /**
   * Set while `panels` is being written to *report* the real panel count, as
   * opposed to being written by the trait to *request* one.
   */
  __srgMirroring?: boolean;
  __srgState(): SnapState;
  __srgOnShapeChange(): void;
  __srgOnPanelsChange(): void;
  __srgOnChildrenChange(): void;
  __srgSyncPanels(): void;
  __srgSyncClasses(): void;
};

type PanelModel = Component & {
  __srgSyncOwnClasses(): void;
};

export const GjsPluginScrollSnap: Plugin = (editor) => {
  editor.Components.addType(SNAP_PANEL_TYPE, {
    model: {
      defaults: {
        name: "Panel",
        tagName: "section",
        // A panel only ever lives inside a port.
        draggable: `.${PORT_CLASS}`,
        // Explicit rather than inherited: accepting content is the entire job.
        droppable: true,
        align: "start",
        attributes: { class: [...PANEL_PERMANENT_CLASSES] },
        traits: ["name", ALIGN_TRAIT],
      },

      init(this: PanelModel) {
        this.on("change:align", this.__srgSyncOwnClasses);
        this.__srgSyncOwnClasses();
      },

      /**
       * Only the alignment family. The snap-stop and the height belong to the
       * port, which writes them onto every panel — the two sets must stay
       * disjoint, or one sync would undo the other. See `classes.ts`.
       */
      __srgSyncOwnClasses(this: PanelModel) {
        const align = (this.get("align") ?? "start") as SnapAlign;
        applyDiff(this, panelDiffOwn(this.getClasses(), align));
      },
    },
  });

  editor.Components.addType(SNAP_TYPE, {
    model: {
      defaults: {
        name: "Scroll snap",
        tagName: "section",
        // Only panels may be dropped directly into a port.
        droppable: `.${PANEL_CLASS}`,
        /**
         * No resize handles: the port's size is `snapHeight` + `heightPx`, and a
         * drag handle writing an inline `height` would fight the class every time.
         */
        resizable: false,
        axis: "y",
        snapHeight: "viewport",
        heightPx: DEFAULT_HEIGHT_PX,
        panels: DEFAULT_PANELS,
        strictness: "mandatory",
        stopAlways: true,
        hideScrollbar: true,
        attributes: { class: [...PORT_PERMANENT_CLASSES] },
        components: Array.from({ length: DEFAULT_PANELS }, panelDefinition),
        traits: [
          "name",
          AXIS_TRAIT,
          SNAP_HEIGHT_TRAIT,
          HEIGHT_PX_TRAIT,
          PANELS_TRAIT,
          STRICTNESS_TRAIT,
          STOP_ALWAYS_TRAIT,
          HIDE_SCROLLBAR_TRAIT,
          ARIA_LABEL_TRAIT,
        ],
      },

      /**
       * `init`, not the type's `updated()` hook — the reasoning at
       * `Columns/grapesjs-plugin.ts:206-215`. `updated()` fires for `status` on
       * every selection and `components` on every child move, so its first line
       * would have to be a hand-rolled property filter.
       */
      init(this: SnapModel) {
        this.on(
          "change:axis change:snapHeight change:heightPx change:strictness " +
            "change:stopAlways change:hideScrollbar",
          this.__srgOnShapeChange,
        );
        this.on("change:panels", this.__srgOnPanelsChange);
        // Fires when a designer deletes, duplicates or drags a panel by hand.
        this.listenTo(
          this.components(),
          "add remove reset",
          this.__srgOnChildrenChange,
        );
        // Reconcile once on construction: this is what makes the one-line form
        // `{ type: "srg-comp-snap-1", panels: 5 }` mean five panels, and what
        // re-derives the classes for a tree loaded from saved JSON.
        this.__srgSyncPanels();
        this.__srgSyncClasses();
      },

      __srgState(this: SnapModel): SnapState {
        return {
          axis: this.get("axis") === "x" ? "x" : "y",
          snapHeight: this.get("snapHeight") === "fixed" ? "fixed" : "viewport",
          heightPx: clampHeightPx(this.get("heightPx")),
          strictness:
            this.get("strictness") === "proximity" ? "proximity" : "mandatory",
          stopAlways: this.get("stopAlways") !== false,
          hideScrollbar: this.get("hideScrollbar") !== false,
        };
      },

      __srgOnShapeChange(this: SnapModel) {
        this.__srgSyncClasses();
      },

      __srgOnPanelsChange(this: SnapModel) {
        /**
         * A **mirrored** write reports what the children already are; it is not a
         * request to change them. Reconciling against it would run a hand-built or
         * pasted 14-panel deck back through `clampPanels` and silently delete two
         * panels' worth of content — exactly the amputation the mirror exists to
         * prevent. Only the trait asks for a number, so only the trait reconciles.
         */
        if (!this.__srgMirroring) this.__srgSyncPanels();
        this.__srgSyncClasses();
      },

      __srgOnChildrenChange(this: SnapModel) {
        const actual = this.components().length;
        // Unclamped on purpose. The flag also terminates the cycle: the
        // `change:panels` this triggers returns without touching `components()`.
        if (this.get("panels") !== actual) {
          this.__srgMirroring = true;
          try {
            this.set("panels", actual);
          } finally {
            this.__srgMirroring = false;
          }
        }
        // A panel dragged in from another deck arrives with that deck's height and
        // snap-stop classes, so re-stamp rather than assuming.
        this.__srgSyncClasses();
      },

      /** Brings the panel count to `panels`, without ever dropping content. */
      __srgSyncPanels(this: SnapModel) {
        const target = clampPanels(this.get("panels"));
        const panels: Components = this.components();
        if (panels.length === target) return;

        if (panels.length < target) {
          panels.add(
            Array.from({ length: target - panels.length }, panelDefinition) as never,
          );
          return;
        }

        const keeper = panels.at(target - 1);
        // Snapshot before removing: the loop would otherwise mutate the collection
        // it is walking.
        const surplus = panels.models.slice(target);

        for (const panel of surplus) {
          const inner = [...panel.components().models];
          /**
           * Re-parent rather than delete. `append` removes each model from its old
           * collection first, so component **identity survives** — and with it the
           * component id every style rule the designer wrote is keyed on. Cloning
           * through `toJSON()` would orphan all of them.
           */
          if (inner.length) keeper?.append(inner as never);
          panel.remove();
        }
      },

      /**
       * Recomputes every derived class on the port and on each panel.
       *
       * Family-based, so a designer's own classes are never touched — see the
       * docblock in `classes.ts` for why `set("class", …)` is not an option.
       */
      __srgSyncClasses(this: SnapModel) {
        const state = this.__srgState();
        applyDiff(this, portDiff(this.getClasses(), state));

        for (const panel of this.components().models) {
          applyDiff(panel, panelDiffFromPort(panel.getClasses(), state));
        }
      },
    },
  });

  editor.BlockManager.add("srg-scroll-snap-1", {
    category: BLOCK_CATEGORY_LAYOUT,
    label: "Scroll snap",
    select: true,
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M5 2h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm0 1v6h14V3H5Zm0 11h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Zm0 1v6h14v-6H5Zm6.5-3.5h1v2h-1v-2Zm-3 0h1v2h-1v-2Zm6 0h1v2h-1v-2Z"/></svg>`,
    content: { type: SNAP_TYPE },
  });
};
