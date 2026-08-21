import type { Component, Editor, Plugin } from "grapesjs";
import {
  FORMAT_RESOLVER_KEY,
  formatDisplayText,
  isValueFormatSpec,
} from "../../datetime/format-naive";

/**
 * The format a bound text component's own resolver asks for, if any.
 *
 * Read through `dataResolverWatchers.getValueOrResolver("props")` — the same
 * public accessor `hasBoundSrc` and the bind picker use. It has to come from the
 * *resolver* rather than the component, because by the time anything renders the
 * `content` prop holds the already-resolved **string** and the resolver is the
 * only thing that still remembers how it should read.
 *
 * Defensive at every step, matching `hasBoundSrc`: this runs on the published
 * render path, where a malformed document must degrade rather than throw.
 */
const formatSpecOf = (model: Component): unknown => {
  const resolvers = model.dataResolverWatchers?.getValueOrResolver?.("props") as
    | Record<string, unknown>
    | undefined;
  const content = resolvers?.content as Record<string, unknown> | undefined;
  if (!content || typeof content !== "object") return undefined;
  const spec = content[FORMAT_RESOLVER_KEY];
  return isValueFormatSpec(spec) ? spec : undefined;
};

type TextViewLike = {
  model: Component;
  getChildrenContainer: () => HTMLElement;
};

/** Whether this component's text comes from a binding at all. */
const hasContentResolver = (model: Component): boolean => {
  const resolvers = model.dataResolverWatchers?.getValueOrResolver?.("props") as
    | Record<string, unknown>
    | undefined;
  const content = resolvers?.content as { type?: unknown } | undefined;
  return !!content && typeof content === "object" && content.type === "data-variable";
};

/**
 * Ask the canvas to repaint this component's text, now.
 *
 * ⚠️ **This exists because changing only the format fires no `change:content`.**
 *
 * `ComponentView` repaints text on exactly two signals: `renderChildren` at mount,
 * and `change:content`. A format change writes a new *resolver* whose resolved
 * value is byte-identical to the one already there — same date, different
 * rendering — and Backbone emits nothing for an unchanged value. Measured:
 * `change:content` fired **zero** times, so the canvas kept the previous text
 * while the model and the published page were both already correct. Picking a
 * format looked completely inert.
 *
 * It is the third appearance of one trap: [ADR 0031] met it as a scrub whose
 * commit matched its last partial and so wrote no undo entry, and [ADR 0033] as a
 * dirtiness check measured against a store the live write had already updated.
 * Same root — **an unchanged value is not an event** — and it will not be the
 * last, because the interesting state here keeps turning out to sit *beside* the
 * value rather than in it.
 *
 * Calls the view's own `updateContent`, deliberately, rather than a private
 * helper: that method already decides format-versus-base, so **clearing** a format
 * repaints back to the raw value through the same path that applied it. Routing
 * around it is how the two directions come to disagree.
 */
const repaintText = (component: Component): void => {
  const holder = component as unknown as {
    getCurrentView?: () => { updateContent?: () => void } | undefined;
    getView?: () => { updateContent?: () => void } | undefined;
  };
  // Headless builds no views at all, which is the normal case on the render path.
  const view = holder.getCurrentView?.() ?? holder.getView?.();
  view?.updateContent?.();
};

/**
 * A bound date reads the way the designer chose it to.
 *
 * ## Why this is a component type and not a resolver patch
 *
 * `DataVariable.prototype.getDataValue` is the one funnel every resolved value
 * passes through — props, attributes, styles, canvas and publish alike — so
 * patching it looks like the whole feature in three lines. It is the wrong seam,
 * for two reasons ([ADR 0034] argues both):
 *
 * 1. **It would break the countdown.** `plugins/Countdown` binds the *same*
 *    `eventDate` into a `data-target-at` attribute and its serialized script
 *    parses that with `naiveToEpoch`; `plugins/Agenda` does the same with
 *    `data-agenda-at`. Handing those `Sabtu, 17 Januari 2027` puts both blocks
 *    into their "unset" state. A format must reach **displayed text only**, and
 *    that distinction does not exist at the resolver.
 * 2. **`DataVariable` is not a runtime export.** It is a type in `index.d.ts`;
 *    the bundle exports `default`, `grapesjs`, `usePlugin`. Reaching the
 *    prototype means digging a live resolver out of a `private` watcher field and
 *    mutating a shared module once per `grapesjs.init` — which
 *    `renderProjectData` calls once per request.
 *
 * So: two overrides on `text`, the seam `plugins/DataSources` already uses for
 * image `src` and `plugins/Link` for `href`. `src`, `href` and style bindings get
 * no formatting, which is correct — none of them displays a date to a reader.
 *
 * ## Two overrides, because the canvas and the page read `content` differently
 *
 * | | reads | when |
 * |---|---|---|
 * | canvas | `ComponentView.updateContent` → `innerHTML` | `renderChildren`, and every `change:content` |
 * | page | `Component.getInnerHTML` → `__innerHTML` | `toHTML`, during the headless render |
 *
 * Headless builds no views, so the model override is the only one that runs
 * there; the canvas never calls `toHTML`. Neither is redundant.
 *
 * ⚠️ **Both must run in `production`.** Editor-only would format the canvas and
 * publish the raw string — the worst possible split, and the same trap
 * `plugins/Link`'s sanitiser had to avoid.
 */
export const GjsPluginValueFormat: Plugin = (editor: Editor) => {
  const textType = editor.Components.getType("text");

  /**
   * Captured before `addType` reassigns them — the same precaution
   * `plugins/DataSources` takes for `baseOnActive`, and it is not optional:
   * `addType` runs `viewToExt.extend(...)` and `compType.view = methods.view`
   * **even when `view` is omitted**, so the reference moves under you.
   *
   * The chain is safe in either plugin order precisely because `extend`
   * subclasses: whichever of this plugin and `plugins/DataSources` runs second
   * inherits the first one's methods.
   */
  const baseUpdateContent = textType?.view?.prototype?.updateContent as
    | ((this: TextViewLike) => void)
    | undefined;
  const baseGetInnerHTML = textType?.model?.prototype?.getInnerHTML as
    | ((this: Component, opts?: object) => string)
    | undefined;

  editor.Components.addType("text", {
    model: {
      /**
       * The published page. `__innerHTML` returns `content` only for a childless
       * component, which is exactly the invariant a bound text node already holds
       * (`content-fields.md` §Text: no children, `editable: false`, or the RTE
       * drops the resolver). The children branch is left strictly alone — a
       * concatenation of child markup is not a date.
       */
      getInnerHTML(this: Component, opts?: object) {
        const html = baseGetInnerHTML?.call(this, opts) ?? "";
        if (this.components().length) return html;

        const spec = formatSpecOf(this);
        return spec ? formatDisplayText(html, spec) : html;
      },
    },
    view: {
      /**
       * The canvas. Falls through to the stock implementation whenever there is no
       * format to apply, so every unbound text component — which is nearly all of
       * them — keeps exactly the behaviour it had, and this plugin costs one
       * property read per render.
       */
      updateContent(this: TextViewLike) {
        const spec = formatSpecOf(this.model);
        if (!spec) {
          baseUpdateContent?.call(this);
          return;
        }

        const hasChildren = this.model.components().length > 0;
        const raw = String(this.model.get("content") ?? "");
        this.getChildrenContainer().innerHTML = hasChildren
          ? ""
          : formatDisplayText(raw, spec);
      },
    },
  } as never);

  /**
   * The repaint the value's own `change` event cannot provide.
   *
   * `__data_values` is where the watchers keep their resolvers, so it changes on
   * exactly the events that matter here — a format picked, a format cleared, and
   * an undo or redo of either — while `content` may not change at all. Verified as
   * the signal that does fire on a format change: `component:update:components`,
   * `change:__data_values`, `component:update:__data_values`, `change`.
   *
   * Gated on *having a content binding*, not on having a **format** — that
   * distinction is the whole difference between the two directions working.
   * Guarding on the format would repaint when one is applied and stay silent when
   * one is removed, so "Show the stored value" would look inert in exactly the way
   * this listener exists to fix.
   *
   * Idempotent: it writes `innerHTML` and sets no model state, so it cannot loop.
   */
  editor.on("component:update:__data_values", (component: Component) => {
    if (component && hasContentResolver(component)) repaintText(component);
  });
};
