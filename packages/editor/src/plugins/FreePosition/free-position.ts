/**
 * Who may be dragged freely, and what a free drag writes.
 *
 * **Everything in this module is pure.** It takes plain records and returns
 * answers; it never reads the DOM, never touches the editor, and never mutates a
 * component. `grapesjs-plugin.ts` owns every measurement and every write.
 *
 * That split is not tidiness. A headless editor has no views, so the gesture
 * itself is unobservable in a unit test — the only way to test the rules is to
 * keep them somewhere that needs no canvas. It is also the shape [ADR 0022]
 * argues for: the decision is declarative and reviewable, and the one place that
 * has to touch live geometry is small enough to read in a sitting.
 *
 * ## There is no stored vocabulary, on purpose
 *
 * Unlike `layout/vocabulary.ts` or `animation/vocabulary.ts`, free positioning
 * invents no attribute and no encoding. A **positioning frame** is a component
 * whose effective `position` establishes a containing block; a **free element** is
 * one whose effective `position` is `absolute`. Both are ordinary CSS the designer
 * can see and edit in the Style Manager, both already round-trip through the save
 * schemas, and neither needs a migration or a decoder that must never throw on the
 * published render path.
 *
 * The same economy as `plugins/Box/box.ts`: the feature that carries no data of its
 * own has nothing to keep in sync.
 */

/** The positions that make an element's own box freely placeable. */
export const FREE_POSITIONS: ReadonlySet<string> = new Set(["absolute"]);

/** The positions that make a component a containing block for absolute children. */
export const FRAME_POSITIONS: ReadonlySet<string> = new Set([
  "relative",
  "absolute",
  "fixed",
  "sticky",
]);

/** Why a component is not free-draggable. Each has a label the canvas shows. */
export type DragRefusal =
  | "not-positioned"
  | "fixed"
  | "fluid-viewport"
  | "in-repeat"
  | "locked"
  | "no-parent"
  | "multi-select";

export type DragVerdict = { ok: true } | { ok: false; reason: DragRefusal };

const OK: DragVerdict = { ok: true };
const no = (reason: DragRefusal): DragVerdict => ({ ok: false, reason });

/**
 * What the canvas says when it refuses, in the designer's words rather than ours.
 *
 * [ADR 0024]'s rule that "both states are labelled" applies with more force here
 * than it did to the loading-screen preview: a mode that silently does nothing to
 * four elements out of five reads as broken. Each label says what is true *and*
 * how to get out of it, because a refusal a designer cannot act on is only
 * marginally better than no refusal at all.
 */
export const REFUSAL_LABEL: Record<DragRefusal, string> = {
  "not-positioned": "Set position to absolute to drag freely",
  fixed: "Fixed elements stay put — use absolute",
  "fluid-viewport": "Pick a device viewport to position",
  "in-repeat": "Repeated items can't be positioned individually",
  locked: "Unlock the block to position this",
  "no-parent": "The page itself can't be positioned",
  "multi-select": "Select one element to drag it",
};

/**
 * The hint for an element the drag will free **by itself** ([ADR 0045]).
 *
 * Not a `REFUSAL_LABEL` entry, deliberately: `not-positioned` is still the verdict
 * the pure layer returns — the refusal ordering guarantees everything that reaches
 * it has already passed the locked/repeat/fluid/fixed checks, so it is exactly the
 * set the drag can convert. What changed is what the *canvas* says about it: the
 * old text told the designer to do something the gesture now does for them.
 */
export const AUTO_FREE_LABEL = "Drag to place it freely";

/**
 * What the *Free position* switch writes when turned **off** ([ADR 0045]).
 *
 * ## `static` is written, never cleared
 *
 * Clearing the declaration (an empty value deletes it) cannot beat a Tailwind
 * class (`absolute inset-0` on a cover) and cannot reach a declaration sitting in
 * another breakpoint's rule — either would leave the switch visibly stuck ON after
 * being toggled off, which reads as broken. An explicit `static` in the unlayered
 * `#id` rule wins the cascade ([ADR 0022]), shows in the CSS tab, and is one undo
 * away from gone.
 *
 * ## What is deliberately left alone
 *
 * - **The seeded `width`** — a real declaration in the Size group; deleting it
 *   behind the designer's back is the [ADR 0022] failure, and in flow a `%` width
 *   is just percent-of-parent: visible, editable, fine.
 * - **The parent frame's `position: relative` / `aspect-ratio`** — other children
 *   may be positioned against that frame, and one child's toggle must not reach
 *   across to a second component.
 *
 * The insets and the axis margins *are* cleared: on `static` they are ignored
 * anyway, so leaving them is only a surprise waiting for the next toggle-on.
 */
export const freePositionOffStyleFor = (): Record<string, string> => ({
  position: "static",
  left: "",
  top: "",
  right: "",
  bottom: "",
  "margin-inline": "",
  "margin-block": "",
});

/**
 * Whether this component may be dragged freely right now.
 *
 * The order matters only for which label wins, and it runs cheapest-first. Two of
 * the refusals are worth more than the one line they cost:
 *
 * - **`locked`.** `LOCK_PROPS` sets `draggable: false` across a locked block's
 *   internals, and `tlb-move` refuses a component whose `draggable` is falsy
 *   outright (`em.logWarning('The element is not draggable')`). Without this the
 *   affordance would be offered and then do nothing, which `plugins/Box` argues is
 *   worse than offering nothing — and the padlock that undoes it is on the same
 *   toolbar. It covers a repeat's template item for free, which [ADR 0014] says is
 *   never unlockable.
 *
 * - **`fluid-viewport`.** The `responsive` device carries `widthMedia: ""` on
 *   purpose, so that a rule written mid-resize lands at base rather than minting a
 *   breakpoint nobody chose (`constants/devices.ts`). That is right for typing a
 *   colour and wrong for dragging: the drag would stamp a *base*, phone-and-up
 *   position measured at whatever arbitrary width the resizer happened to sit at.
 *
 * `fixed` is refused as its own case rather than folded into `not-positioned`, so
 * the label can say something true. See `README` in the ADR for the three reasons;
 * widening to `fixed` later is one entry in {@link FREE_POSITIONS}.
 */
export const freeDragVerdict = (input: {
  /** The **effective** position — computed, not the `#id` rule. See the plugin. */
  position: string;
  isWrapper: boolean;
  hasParent: boolean;
  draggable: boolean;
  isFluidViewport: boolean;
  inCollection: boolean;
  selectionCount: number;
}): DragVerdict => {
  if (input.isWrapper || !input.hasParent) return no("no-parent");
  if (!input.draggable) return no("locked");
  if (input.selectionCount > 1) return no("multi-select");
  if (input.isFluidViewport) return no("fluid-viewport");
  if (input.inCollection) return no("in-repeat");
  if (input.position === "fixed") return no("fixed");
  if (!FREE_POSITIONS.has(input.position)) return no("not-positioned");

  return OK;
};

/**
 * Whether offering to *make* this component freely positioned would work.
 *
 * The same refusals, minus the one the action is about to satisfy — and one more:
 * a component that is already free has the drag affordance, so a button offering
 * to free it again is noise. `plugins/Box`'s `canWrapInBox` is the shape.
 */
export const canFreePosition = (input: {
  position: string;
  isWrapper: boolean;
  hasParent: boolean;
  draggable: boolean;
  isFluidViewport: boolean;
  inCollection: boolean;
}): boolean => {
  if (input.isWrapper || !input.hasParent) return false;
  if (!input.draggable) return false;
  if (input.isFluidViewport) return false;
  if (input.inCollection) return false;

  return !FREE_POSITIONS.has(input.position) && input.position !== "fixed";
};

/**
 * Tailwind utilities that anchor an element from the right or the bottom.
 *
 * Matched against the class string because **computed style cannot answer this**:
 * it resolves `left` and `right` to used pixel values whatever produced them, so a
 * box anchored by `right-4` and one anchored by `left-4` look identical from
 * there. Only the *specified* value distinguishes them, and in this codebase the
 * specified value usually lives in a class rather than a rule — `inset-0` on the
 * cover scrim being the example [ADR 0022] was written about.
 *
 * Deliberately narrow. A false negative costs a nudge in the wrong direction that
 * the designer immediately sees and undoes; a false positive writes
 * `right: auto` onto a box that needed its right anchor and quietly changes its
 * width, which is the failure that does not announce itself.
 */
const ANCHOR_CLASS_X = /(?:^|\s|:)-?(?:right|end|inset(?:-x)?)-/;
const ANCHOR_CLASS_Y = /(?:^|\s|:)-?(?:bottom|inset(?:-y)?)-/;
const ANCHOR_CLASS_ALL = /(?:^|\s|:)inset-0(?:$|\s)/;

/**
 * Whether this element is already anchored from the far edge on `axis`.
 *
 * When it is, the drop has to write `right: auto` (or `bottom: auto`) alongside
 * `left`, because an absolutely positioned box given both `left` and `right` is
 * over-constrained: the browser keeps both and stretches the box between them, so
 * a drag would silently resize the thing instead of moving it. When it is *not*,
 * writing `auto` unconditionally would be its own bug — it collapses an
 * `inset-0` scrim the first time anybody touches it.
 *
 * `specified` is every `#id` declaration that applies at the current viewport,
 * base first; `className` is the element's class string.
 */
export const hasCompetingAnchor = (
  axis: "x" | "y",
  specified: Record<string, unknown>[],
  className: string,
): boolean => {
  const far = axis === "x" ? "right" : "bottom";

  for (const style of specified) {
    const value = style?.[far];
    if (typeof value === "string" && value.trim() && value.trim() !== "auto") {
      return true;
    }
  }

  if (ANCHOR_CLASS_ALL.test(` ${className} `)) return true;

  return (axis === "x" ? ANCHOR_CLASS_X : ANCHOR_CLASS_Y).test(
    ` ${className} `,
  );
};

/**
 * A px measurement as a percentage of `basis`, or `""` when there is no basis.
 *
 * Two decimals: fine enough that a 390px phone resolves to well under a pixel,
 * coarse enough that the emitted stylesheet stays readable. A non-positive basis
 * means the frame has not been laid out and there is no honest answer — the caller
 * keeps px rather than dividing by zero and writing `Infinity%`.
 */
export const pxToPercent = (px: number, basis: number): string => {
  if (!Number.isFinite(px) || !Number.isFinite(basis) || basis <= 0) return "";
  return `${Math.round((px / basis) * 10000) / 100}%`;
};

/** The units a drag can preserve, because their basis is unambiguous. */
export type DragUnit = "px" | "%";

/**
 * A length as a number and its unit, or `null`.
 *
 * Replaces the old `parsePx`, which only ever answered about `px` and had no
 * callers. Conventions from `SelectionHandle/rotation.ts`'s `parseRotate`: total
 * function, never `NaN`, and only the shapes a declaration can actually hold —
 * `calc()`, `var()` and keywords are `null` rather than a guess, because a drag
 * that "kept the unit" of `calc(100% - 2rem)` would be inventing one.
 *
 * A bare `0` parses with an empty unit, which is legal CSS and means the caller
 * has no unit to preserve.
 */
export const parseLength = (
  value: unknown,
): { value: number; unit: string } | null => {
  if (typeof value !== "string") return null;
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)\s*$/i.exec(value);
  if (!match) return null;
  const parsed = parseFloat(match[1]!);
  return Number.isFinite(parsed)
    ? { value: parsed, unit: match[2] ?? "" }
    : null;
};

/**
 * Which unit a drag should write on an axis, given every `#id` declaration that
 * applies — narrowest first, the shape `getDeviceMedias` produces.
 *
 * **Only `px` wins; everything else falls back to `%`.** That is not laziness:
 * `%` is the seeded default ([ADR 0027]) and the only other unit whose basis the
 * drag actually measures. `rem` or `vh` would need a basis this code does not
 * have, and silently converting them to px would lose the authoring intent — so
 * an element authored in `rem` keeps `%` and the designer can type the value they
 * want. Recorded in [ADR 0030].
 *
 * The last declaration wins, which is the mobile-first cascade: a tablet rule
 * overrides the base one.
 */
export const dragUnitFor = (
  specified: Record<string, unknown>[],
  key: "left" | "top" | "right" | "bottom",
): DragUnit => {
  let unit: DragUnit = "%";

  for (const style of specified) {
    const parsed = parseLength(style?.[key]);
    if (parsed) unit = parsed.unit === "px" ? "px" : "%";
  }

  return unit;
};

/**
 * What to write on a parent to make it a positioning frame.
 *
 * Only what is missing. A parent that already establishes a containing block keeps
 * whatever established it — a class, a rule, a `transform` — and one that already
 * sizes itself keeps that too. Overwriting a declaration the designer wrote is the
 * failure [ADR 0022] is about, and it is no less so for arriving from a command
 * than from a stylesheet.
 *
 * The height, when it is needed, is an **`aspect-ratio`** rather than a pixel
 * height, and that is the whole reason percentages work: a proportional frame
 * scales with the viewport, so its percentage-positioned children hold their
 * relative layout instead of needing a fresh drag at every breakpoint. It is
 * needed exactly when pulling this child out of flow would leave the frame with no
 * in-flow content left to give it a height — a frame of only absolute children
 * measures zero, and the two things that hide that on the canvas
 * (`EMPTY_STATE_CSS`'s `position: relative` and `min-height: 56px`) are both
 * canvas-only and both absent from `HEADLESS_RENDER_OPTIONS`.
 */
export const frameStyleFor = (args: {
  needsPosition: boolean;
  needsHeight: boolean;
  width: number;
  height: number;
}): Record<string, string> => {
  const style: Record<string, string> = {};

  if (args.needsPosition) style.position = "relative";

  if (args.needsHeight && args.width > 0 && args.height > 0) {
    style["aspect-ratio"] =
      `${Math.round(args.width)} / ${Math.round(args.height)}`;
  }

  return style;
};

/**
 * What to write on the element being freed, given its measured box in the frame.
 *
 * Percentages on every length, so the element scales with the frame rather than
 * drifting out of it.
 *
 * `width` is included because an absolutely positioned box is shrink-to-fit: in
 * flow it filled its parent, and out of flow it would collapse to its text the
 * instant `position` changed. **`height` is written only when the caller passes
 * one** — `snapshotsHeight` in `freeform.ts` says which types that is. Text stays
 * content-driven so a longer name or a translated label is never clipped;
 * everything else keeps its exact rendered height, because a flex-stretched box
 * collapsing at the moment of conversion was the reported bug.
 *
 * ## ⚠️ Margins are zeroed, explicitly — the fix for the conversion jump
 *
 * CSS `left`/`top` on an absolute box offset the **margin** edge, so an element
 * carrying `mt-8` used to land 32px below where it was measured, at the instant
 * of conversion. Explicit zeros rather than deletions, for the same reason the
 * OFF path writes an explicit `static`: a deleted declaration cannot beat a
 * Tailwind margin class, and the jump would quietly return. With margins zero,
 * the margin edge *is* the border edge, and `left`/`top` place the box exactly
 * where `getBoundingClientRect` saw it. (A border on the frame still shifts the
 * containing-block origin by its width — pre-existing, `{#percentage-basis-mismatch}`.)
 */
export const elementStyleFor = (args: {
  left: number;
  top: number;
  width: number;
  /** The rendered height, passed only for types that snapshot it. */
  height?: number;
  frameWidth: number;
  frameHeight: number;
}): Record<string, string> => {
  const style: Record<string, string> = {
    position: "absolute",
    "margin-inline": "0",
    "margin-block": "0",
  };

  const left = pxToPercent(args.left, args.frameWidth);
  const top = pxToPercent(args.top, args.frameHeight);
  const width = pxToPercent(args.width, args.frameWidth);

  if (left) style.left = left;
  if (top) style.top = top;
  if (width) style.width = width;

  if (typeof args.height === "number") {
    const height = pxToPercent(args.height, args.frameHeight);
    if (height) style.height = height;
  }

  return style;
};

