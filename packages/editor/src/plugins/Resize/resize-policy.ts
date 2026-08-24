/**
 * Which things get resize handles, on which axes, and why each.
 *
 * Pure: plain readings in, an answer out. No DOM, no editor, no component
 * mutation — the same shape as `FreePosition/free-position.ts`, and for the same
 * reason. The interesting part of a resize is the *decision*; the rest is pointer
 * bookkeeping GrapesJS already owns.
 *
 * ## Nothing here is ever written to a component
 *
 * `CommandSelectComponent.initResize` triggers `component:resize:init` with a
 * **mutable** options object and then reads `opts.resizable` back out of it. So a
 * listener decides resizability per selection, at selection time, and the model is
 * never touched. That matters more than it looks:
 *
 * `resizable` is **not** in `Component.toJSON`'s delete list, and `getChangedProps`
 * drops a prop only when it `===` the type's default. Measured consequence: a
 * per-instance `component.set('resizable', {...})` **serialises into
 * `projectData`** — and from there it is copied into every invitation started from
 * the template ([ADR 0002]) and carried into the marketplace by `serializeBlock`.
 * That is precisely the failure [ADR 0027] rejected `setDragMode` over. Deciding on
 * an event instead means there is nothing to leak, and no migration to write.
 *
 * A second consequence of the same measurement: because a value that differs from
 * the type default always leaks, `resizable` **cannot** be varied per instance
 * through the model at all. Anything conditional — per element, per mode — has to
 * happen on this event. It is not merely the tidier route, it is the only one.
 *
 * ## Designer mode is the gate
 *
 * Handles appear only while designer mode is on, exactly like free dragging. A
 * resize writes `width`/`height` into the `#id` rule, and because the project
 * stylesheet is unlayered ([ADR 0022]) that declaration **outranks** `size-full`,
 * `h-screen` and every `md:` override — permanently, on the canvas *and* the
 * published page. It is the same hazard `FreePosition`'s `dragger.onStart` override
 * exists to prevent. That is a fine thing for a designer who asked for it and a
 * trap for a customer who did not, so it rides behind the same toggle.
 */

/** Which edges a thing may be dragged on. */
export type ResizeAxes = "both" | "width" | "height" | "none";

/**
 * Every named handle off.
 *
 * GrapesJS defaults all eight to `true`, so a config that only *adds* would still
 * show the corners. Callers turn on what they need and nothing else. `minDim: 1`
 * rather than the default `10`: a spacer three pixels tall is a legitimate thing to
 * want, and a floor of ten silently refuses it.
 */
export const RESIZER_BASE = {
  tl: 0,
  tc: 0,
  tr: 0,
  cl: 0,
  cr: 0,
  bl: 0,
  br: 0,
  bc: 0,
  minDim: 1,
} as const;

/**
 * The handle config for a set of axes, or `false` for none.
 *
 * `cr` (centre-right) and `bc` (bottom-centre) only — never the left or top edges.
 * Dragging a left edge has to move the element's *position* as well as its size to
 * look right, and position is `FreePosition`'s business: two systems writing
 * `left` in one gesture is how they disagree. The bottom-right corner is offered
 * for `both` so a proportional drag has somewhere to start.
 */
export const resizerFor = (
  axes: ResizeAxes,
  extra: Record<string, unknown> = {},
): Record<string, unknown> | false => {
  if (axes === "none") return false;

  return {
    ...RESIZER_BASE,
    ...(axes === "width" || axes === "both" ? { cr: 1 } : {}),
    ...(axes === "height" || axes === "both" ? { bc: 1 } : {}),
    ...(axes === "both" ? { br: 1 } : {}),
    ...extra,
  };
};

/**
 * What gains handles that had none, keyed by component type.
 *
 * ## This table deliberately does **not** list things that already resize
 *
 * A type that declares `resizable` in its own defaults has already made the
 * decision, with its own reasons, and is respected as-is: GrapesJS ships
 * `{ ratioDefault: 1 }` on `image` and `{ ratioDefault: true }` on `svg`, and
 * `plugins/Columns` gives its row height and its cell width. Restating any of that
 * here would be a second source of truth for one decision, and the first thing to
 * drift. So this covers only the gap: things a designer sizes by hand that nothing
 * had thought to make resizable.
 *
 * That is also what keeps the Columns **cell** correct. A cell is a plain `<div>`
 * with a class, so its type is `""` — the same key as a Box. Keying on type alone
 * would hand it the bottom handle its plugin deliberately withheld, because the row
 * owns height. Respecting its own declaration avoids needing to special-case it.
 *
 * **Unlisted means no handles.** An allow-list, not a deny-list: a wrong `none`
 * costs a designer a trip to the Style panel, a wrong `both` freezes a dimension
 * and clips a customer's content on a published page nobody looks at again.
 */
export const RESIZE_POLICY: Readonly<Record<string, ResizeAxes>> = {
  /**
   * The designer's own box — a Box, a spacer, a hero. This is the case the whole
   * feature is for, and the empty string is a real key rather than a missing one:
   * GrapesJS reports an untyped `<div>` as `type: ""`, which is what `plugins/Box`
   * produces since it is deliberately not a registered type.
   */
  "": "both",

  /**
   * Width only, and deliberately not height. A designer narrows a heading to
   * control where it wraps; freezing its height clips the longest plausible
   * customer value — a longer name, or an Indonesian translation of the same
   * label. It is the same asymmetry `elementStyleFor` follows when it writes
   * `width` on a free-positioned element and never `height`.
   */
  text: "width",
  link: "width",
};

/** Why a resize was refused, for the cases worth telling a designer about. */
export type ResizeRefusal =
  | "not-designer"
  | "denied"
  | "in-repeat"
  | "not-resizable";

export type ResizeVerdict =
  /** Keep whatever the type already declared — it made this decision itself. */
  | { kind: "declared" }
  | { kind: "axes"; axes: Exclude<ResizeAxes, "none"> }
  | { kind: "none"; reason: ResizeRefusal };

/**
 * Whether this thing may be resized right now, and how.
 *
 * Ordered cheapest-first, and the order decides which refusal wins — the same
 * contract `freeDragVerdict` documents.
 *
 * The refusals apply **even to a type that declared its own handles**, which is the
 * point of checking them first: designer mode still gates an image, a repeat row is
 * still off limits, and a multiple selection still refuses. Only once every gate
 * has passed does a type's own declaration win over this table.
 *
 * `denied` covers elements a canvas sheet asserts a size on with `!important`: a
 * handle there appears to do nothing on the canvas while writing a real declaration
 * to the published page, which is the worst of both.
 */
export const resizeVerdict = (input: {
  /** `component.get("type")`; `""` for a plain container. */
  type: string;
  /** Did the type already declare `resizable`? Then it owns the answer. */
  declared: boolean;
  /** Is designer mode on? */
  designer: boolean;
  /** On the deny-list — a canvas sheet asserts this element's size. */
  denied: boolean;
  /** Inside a repeat, where size is the data's business. */
  inCollection: boolean;
  /** More than one thing selected. */
  selectionCount: number;
}): ResizeVerdict => {
  if (!input.designer) return { kind: "none", reason: "not-designer" };
  if (input.denied) return { kind: "none", reason: "denied" };
  if (input.inCollection) return { kind: "none", reason: "in-repeat" };
  // GrapesJS resizes `em.getSelected()` alone, so handles under a multiple
  // selection would silently resize one of them. Refuse, as the drag gate does.
  if (input.selectionCount > 1) {
    return { kind: "none", reason: "not-resizable" };
  }

  if (input.declared) return { kind: "declared" };

  const axes = RESIZE_POLICY[input.type] ?? "none";
  if (axes === "none") return { kind: "none", reason: "not-resizable" };

  return { kind: "axes", axes };
};

/**
 * The verdict as something `component:resize:init` will accept.
 *
 * `declared` hands back the incoming value untouched, which is how a type keeps its
 * own ratio lock and its own choice of edges.
 */
export const resizableFor = (
  verdict: ResizeVerdict,
  declaredValue: unknown,
): unknown => {
  if (verdict.kind === "none") return false;
  if (verdict.kind === "declared") return declaredValue;
  return resizerFor(verdict.axes);
};
