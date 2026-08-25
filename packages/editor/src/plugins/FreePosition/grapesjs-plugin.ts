import type { Component, Editor, Plugin } from "grapesjs";
import { isCollection, isCollectionItem } from "../../blocks/collection-item";
import { RESPONSIVE_DEVICE_ID } from "../../components/Editor/constants/devices";
import { getDeviceMedias } from "../../helper/device-medias";
import {
  FREEFORM_ATTR,
  freeformOnPlan,
  snapshotsHeight,
} from "./freeform";
import {
  constraintUnitFor,
  dragConstraintStyleFor,
  readConstraint,
} from "../../constraints/constraints";
import {
  nudgeAxis,
  nudgeDelta,
  nudgeStyleFor,
  type NudgeDirection,
} from "./nudge";
import { specifiedStyles as readSpecifiedStyles } from "../../helper/specified-styles";
import { LOADER_ATTR } from "../../loader/vocabulary";
import {
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  FREEPOS_ATTR,
} from "./free-position-canvas-css";
import {
  canFreePosition,
  elementStyleFor,
  frameStyleFor,
  freeDragVerdict,
  freePositionOffStyleFor,
  hasCompetingAnchor,
  AUTO_FREE_LABEL,
  REFUSAL_LABEL,
  type DragVerdict,
} from "./free-position";

/**
 * Designer mode: free dragging for elements the designer has positioned.
 *
 * ## The mechanism, in one paragraph
 *
 * GrapesJS's `tlb-move` resolves `mode = opts.mode || target.get('dmode') ||
 * em.get('dmode')` and, when the mode is `absolute`, routes to
 * `core:component-drag` — free pixel dragging with snap guides — instead of the
 * flow Sorter. `CommandAbstract.callRun` fires `command:run:before:<id>` with
 * **the same options object** it is about to pass to `run`, so setting
 * `options.mode = "absolute"` there grants free drag for exactly one gesture. That
 * is the whole gate: no component property, no document write, no undo entry — and
 * it covers every way a drag can start: the native `dragstart` that
 * `ComponentView` binds on every element it stamps `draggable="true"` — which is
 * now the only one, since the `.gjs-cv-tools` move handle went with the floating
 * toolbar (ADR 0028) — and `tlb-move` however else it is invoked.
 *
 * ## Why not `setDragMode`, which is the API that looks right
 *
 * Because it persists. `Component.setDragMode` is `set('dmode', value)`, the
 * Component default is `dmode: ''`, and `getChangedProps` — which is what
 * `avoidDefaults: true` runs — deletes only props whose value *equals* the
 * default. `'absolute' !== ''`, and unlike `toolbar`, `traits`, `status`, `open`
 * and `delegate`, `dmode` is **not** in `toJSON`'s delete list.
 *
 * So it would be saved into `projectData`, copied into every invitation started
 * from the template ([ADR 0002]), and carried into the marketplace by
 * `serializeBlock`, which builds from `toJSON()`. Nothing would reject it: the data
 * column is typed `array<object>` and the block endpoint is
 * `z.record(z.string(), z.any())`. It would simply mean that months later a
 * customer's invitation free-drags components with no UI anywhere saying why —
 * silent, permanent, and exactly the failure [ADR 0020] and [ADR 0024]'s Pattern C
 * exist to prevent. It would also cost one undo entry per component per toggle,
 * since `dmode` is in neither `_undoexc` nor the `hasSkip` exclusions.
 *
 * ## Why the gate reads computed style
 *
 * `Component.getStyle()` returns the `#id` CssComposer rule for the currently
 * selected device and nothing else — not classes, not the cascade. In this
 * codebase that is almost never where `position` lives: the cover root is
 * `fixed inset-0`, its container, backdrop and overlay are `absolute inset-0`, and
 * the Location map, the Lottie stage and the loading screen are all positioned by a
 * class or a sheet. A gate on `getStyle().position` would refuse every one of them,
 * which is to say it would refuse everything the mode exists for. It would also
 * refuse an element positioned at base while Tablet is selected, because there is
 * no tablet rule to find.
 *
 * `getComputedStyle(el).position` sees all four sources. [ADR 0022] rejected
 * "deciding in JavaScript" and that rejection stands — but it was about a stamp
 * taken **at load**, racing Tailwind's promise-chained browser compile and losing
 * (`docs/RISKS.md` `#empty-state-measures-early`). This read happens on mousedown,
 * long after that compile has settled, and its answer is used once and thrown away
 * rather than written to the model. Different question, different answer; the
 * distinction is recorded here so nobody "fixes" it back.
 */

/** The mode. Stateful — `run`/`stop`, like `snap:preview`. */
// Both live in `./free-position-gate`, which the canvas indicator reads without
// importing this plugin. Re-exported so every existing import path keeps
// resolving.
export { FREE_POSITION_COMMAND, DENY_SELECTOR } from "./free-position-gate";
import {
  canFreePositionNow as gateCanFreePositionNow,
  FREEFORM_CONTAINER_COMMAND,
  inFreeformContainer,
  DENY_SELECTOR,
  FREE_POSITION_COMMAND,
  FREE_POSITION_ELEMENT_COMMAND,
} from "./free-position-gate";

/** Makes the selected component free, preparing its parent if it has to. */
export { FREE_POSITION_ELEMENT_COMMAND };

/** Inline SVG, because a GrapesJS toolbar item's `label` is an HTML string. */
const FREE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M12 2v20M2 12h20M5 5l2 2M19 5l-2 2M5 19l2-2M19 19l-2-2"/></svg>`;

type ToolbarItem = {
  command?: unknown;
  label?: string;
  attributes?: Record<string, unknown>;
};

/**
 * Elements the canvas cannot tell the truth about, and so must never move.
 *
 * One entry, and it earns its place. `loader-canvas-css.ts` asserts
 * `position: relative !important` on the loading screen (and `fixed !important`
 * when pinned) so the splash can be *designed* rather than covering the canvas —
 * while the published sheet, `loader/loader-css.ts`, is an ordinary
 * `[data-srg-loader]` selector at (0,1,0).
 *
 * Drag it and both halves go wrong at once: on the canvas the `!important` rule
 * outranks the new `#id` rule so **nothing appears to happen**, and on the
 * published page that same `#id` rule at (1,0,0) beats the attribute selector, so
 * the splash silently stops being a full-screen overlay and becomes a small
 * absolutely positioned box at the dragged coordinates. A guest sees it; the
 * designer never does.
 *
 * [ADR 0024] permits that mirror to use `!important` — "a zero-specificity mirror
 * would lose to a stray `relative` and show the designer something the published
 * page will not do". That argument is sound, and this is its cost: wherever a canvas
 * sheet asserts `position` with `!important`, the element is not draggable, because
 * the editor cannot show you what you did. A deny-list, not an inference — if a
 * ninth sheet ever asserts `position`, it belongs here.
 */

export const GjsPluginFreePosition: Plugin = (editor: Editor) => {
  const canvasDoc = (): Document | undefined => {
    try {
      return editor.Canvas.getDocument() ?? undefined;
    } catch {
      return undefined;
    }
  };

  const canvasBody = (): HTMLElement | undefined => {
    try {
      return editor.Canvas.getBody() ?? undefined;
    } catch {
      return undefined;
    }
  };

  const isOn = (): boolean => editor.Commands.isActive(FREE_POSITION_COMMAND);

  /**
   * The component's element, **only if it is an Element**.
   *
   * A `textnode` component's `getEl()` hands back a DOM `Text`, which is
   * `isConnected` and passes an existence check but has no `getAttribute` — so it
   * throws on first use rather than being skipped. Same guard as
   * `plugins/EmptyState`.
   */
  const elementOf = (component: Component): HTMLElement | undefined => {
    const el = (component as { getEl?: () => Node | undefined }).getEl?.();
    return el?.nodeType === 1 ? (el as HTMLElement) : undefined;
  };

  const effectivePosition = (el: HTMLElement): string =>
    el.ownerDocument?.defaultView?.getComputedStyle(el).position ?? "static";

  const isFluidViewport = (): boolean =>
    editor.Devices.getSelected()?.get("id") === RESPONSIVE_DEVICE_ID;

  const inCollection = (component: Component): boolean => {
    let node: Component | undefined = component;
    while (node) {
      if (isCollection(node) || isCollectionItem(node)) return true;
      node = node.parent();
    }
    return false;
  };

  const isDenied = (el: HTMLElement): boolean =>
    el.matches(DENY_SELECTOR) || !!el.closest(DENY_SELECTOR);

  /**
   * The live verdict for a component, or a refusal.
   *
   * Computed on demand and never cached. A cached answer would go stale on a class
   * edit, a device switch, a lock toggle or a Tailwind recompile — and each of those
   * is something a designer does mid-session and then wonders why the handle has
   * stopped matching what they can see.
   */
  const verdictFor = (component: Component): DragVerdict => {
    const el = elementOf(component);
    if (!el) return { ok: false, reason: "no-parent" };
    if (isDenied(el)) return { ok: false, reason: "locked" };

    return freeDragVerdict({
      position: effectivePosition(el),
      isWrapper: component.get("type") === "wrapper",
      hasParent: !!component.parent(),
      draggable: component.get("draggable") === true,
      isFluidViewport: isFluidViewport(),
      inCollection: inCollection(component),
      selectionCount: editor.getSelectedAll().length,
    });
  };

  /**
   * Whether this component is already anchored from the far edge on `axis`.
   *
   * Reads the two places a *specified* value can be found — its own `#id` rules
   * across every media that applies, and its class string. Computed style is no use
   * here: it resolves `left` and `right` to used pixels whichever one was written,
   * so it cannot tell a right-anchored box from a left-anchored one.
   *
   * `helper/device-medias` mirrors `EditorModel.getCurrentMedia`'s formula rather
   * than calling it, because we need *all* of them and it returns only the
   * current one.
   */
  /**
   * Every `#id` declaration that applies to this component, narrowest first.
   *
   * `Css.getIdRule` rather than `component.getStyle({ mediaText })`: the latter
   * reaches the same rule at runtime but is not typed for a `mediaText`, and a
   * cast here would hide the day that stops being true.
   *
   * Shared by the anchor check and the unit resolution below — two questions
   * about the same *specified* values, which computed style cannot answer because
   * it resolves both `left` and `right`, and both `px` and `%`, to used pixels.
   */
  // Lifted to `helper/specified-styles.ts` once it had four callers — the two
  // below, plus the constraint reader and the constraint pad.
  const specifiedStyles = (component: Component): Record<string, unknown>[] =>
    readSpecifiedStyles(editor, component);

  const competingAnchor = (component: Component, axis: "x" | "y"): boolean =>
    hasCompetingAnchor(
      axis,
      specifiedStyles(component),
      elementOf(component)?.className ?? "",
    );

  // ---------------------------------------------------------------------------
  // The gate
  // ---------------------------------------------------------------------------

  /**
   * Set between the two hooks below, and only between them.
   *
   * `tlb-move` calls `core:component-drag` **synchronously** inside its own `run`,
   * so there is no window in which this can be read stale by anything else. It is a
   * handshake rather than state: hook B has no other way to know whether the
   * `core:component-drag` it is looking at came from a gesture we approved, and it
   * must not touch one that did not — the block-drop path runs the same command.
   */
  let approved: Component | null = null;

  /**
   * Hook A — grant free drag for this gesture, converting on the way when the one
   * convertible refusal is all that stands.
   *
   * ⚠️ **This amends [ADR 0027]'s fall-through, for exactly one refusal.** A static
   * element used to fall through to the flow Sorter, with *Free position* as a
   * separate act — Figma's entry inverted. Now `not-positioned` runs the same
   * measured conversion the menu action runs, re-reads the verdict, and the drag
   * proceeds ([ADR 0045]). Every *other* refusal still falls through: locked,
   * in-repeat, fluid-viewport, fixed and multi-select are states a gesture must not
   * silently change.
   *
   * The ordering of `freeDragVerdict` is what makes this safe with no second gate:
   * every check `canFreePositionNow` would refuse runs **before** `not-positioned`,
   * so anything that reaches that verdict is convertible. The command still
   * re-checks internally, and the verdict is re-read after it runs — a conversion
   * that failed for any reason leaves the gesture with the Sorter, not broken.
   *
   * Undo is **two entries**, deliberately: the conversion is one (its writes are
   * a single synchronous callstack, so magic fusion groups them — see the command
   * itself), the drag another, because the drag's writes land in later callstacks
   * with their own fusion index. First ⌘Z returns the element to where the drag
   * picked it up, still free; the second restores flow — and now genuinely
   * un-frames the parent, which the old `um.stop()` framing silently kept. An
   * Escape-cancel leaves the element freed but unmoved, because `Dragger.stop`
   * restores only `left`/`top` — one ⌘Z clears it.
   */
  editor.on(
    "command:run:before:tlb-move",
    ({ options }: { options: Record<string, unknown> }) => {
      approved = null;
      if (!isOn()) return;

      // Resolved the way `tlb-move` resolves it, including the array form.
      const raw = options.target;
      const targets = (
        Array.isArray(raw) ? raw : raw ? [raw] : editor.getSelectedAll()
      ) as Component[];
      const target = targets[targets.length - 1];
      if (!target) return;

      let verdict = verdictFor(target);
      if (!verdict.ok && verdict.reason === "not-positioned") {
        /*
         * ⚠️ **The container decides** ([ADR 0047], narrowing [ADR 0045]). A
         * static child of a *freeform* container converts and moves freely; a
         * static child of a *layout* container falls through untouched, so
         * `tlb-move` runs its flow Sorter and the drag **reorders** with the
         * insertion placeholder — the gesture ADR 0045 had removed globally.
         */
        if (!inFreeformContainer(target)) return;

        editor.runCommand(FREE_POSITION_ELEMENT_COMMAND, { component: target });
        // Synchronous by construction: the command's writes land through the
        // CssComposer before it returns, and Hook B's reads are computed style.
        verdict = verdictFor(target);
      }
      if (!verdict.ok) return;

      options.mode = "absolute";
      approved = target;
    },
  );

  /**
   * Hook B — replace the parts of `core:component-drag` that write things.
   *
   * `CommandComponentDrag.run` builds its dragger config as
   * `Object.assign({ onStart: this.onStart, getPosition: this.getPosition, … },
   * opts.dragger)`, so anything passed in `dragger` **replaces** the built-in. It
   * also computes `guidesTarget` and `guidesStatic` itself, before the dragger
   * starts — so overriding `onStart` costs no snapping.
   *
   * Three overrides, each fixing a specific way the stock command damages a
   * document:
   *
   * 1. **`onStart` writes nothing.** The original tests
   *    `if (style.position !== 'absolute')` and, when true, writes
   *    `{ position: 'absolute', width: '<measured>px', height: '<measured>px' }`.
   *    Since the project stylesheet is *unlayered* on both surfaces while Tailwind
   *    utilities sit in `@layer utilities` ([ADR 0022]), that frozen
   *    `#id{width:320px}` outranks `w-xs`, `size-full` and every `md:` override —
   *    on the canvas *and* on the published page, at every viewport, permanently.
   *    One drag of a `fixed` element was enough. Removing it also makes Escape
   *    genuinely cancel: `Dragger.stop` restores `left`/`top` only, so anything else
   *    `onStart` had written would have survived the cancel.
   *
   * 2. **`getPosition` measures instead of parsing.** The original does
   *    `parseFloat(target.getStyle().left ?? '0')` — the `#id` rule at the current
   *    media. For an element positioned by a Tailwind class, or positioned at base
   *    while Tablet is selected, that rule does not exist and the start point is
   *    `(0, 0)`: the element teleports to its containing block's origin on the first
   *    pixel of movement, which is the *commonest* gesture — free it, then drag it.
   *    Computed `left`/`top` are used values against the real containing block,
   *    whatever established it (a class, a rule, a `transform`, `contain: paint`),
   *    which is also why this is immune to the frame-layout measurement problem
   *    `Canvas.offset` has: that helper adds `documentElement.scrollTop`, and in
   *    frame mode above 768px the canvas `<body>` is the scroller instead.
   *
   * 3. **`container` scopes pointer tracking to the frame.**
   *    `Dragger.getContainerEl` falls back to `[document, frameDoc, opts.doc]` and
   *    binds `mousemove dragover` on **all** of them. The outer document's `clientX`
   *    is screen space, offset by the panel and unscaled by canvas zoom, so moving
   *    the cursor onto the blocks sidebar mid-drag teleports the element by the
   *    origin difference — and `mouseup` there commits it. Scoping the container
   *    fixes the tracking; `mouseup` stays bound to every document, so releasing
   *    outside the canvas still ends the drag.
   */
  editor.on(
    "command:run:before:core:component-drag",
    ({ options }: { options: Record<string, unknown> }) => {
      const target = approved;
      approved = null;
      if (!target) return;

      const el = elementOf(target);
      if (!el) return;

      const win = el.ownerDocument?.defaultView;
      const frame = el.offsetParent as HTMLElement | null;

      /**
       * One reader for an inset, shared with `getPosition` below.
       *
       * Deliberately the same function on both sides: the origin the far edge is
       * measured from must not disagree with the origin the dragger counts its
       * delta from, because the whole far-edge derivation is `origin.end - (start -
       * origin.start)` and rests on those two being the same number.
       */
      const insetOf = (prop: "left" | "top" | "right" | "bottom"): number => {
        const value = parseFloat(win?.getComputedStyle(el)[prop] ?? "");
        return Number.isFinite(value) ? value : Number.NaN;
      };

      /**
       * The constraint and the unit, resolved **once per gesture** rather than per
       * move.
       *
       * Once per gesture because neither answer can change mid-drag — and because
       * the drag is about to overwrite the very declarations it is reading.
       *
       * A drag moves a constraint's *numbers* and never its mode ([ADR 0042]), so
       * the mode read here is what every write in this gesture will preserve. The
       * unit comes off the edge that mode actually pins: a right-docked element's
       * authored unit lives on `right`, and reading `left` would find nothing and
       * fall back to `%`, converting a px dock into a proportional one.
       *
       * An element positioned only by a Tailwind class has no declaration to read,
       * so the first drag necessarily invents one: mode `start`, unit `%`.
       */
      const specified = specifiedStyles(target);
      const modeX = readConstraint("x", specified);
      const modeY = readConstraint("y", specified);
      const unitX = constraintUnitFor("x", modeX, specified);
      const unitY = constraintUnitFor("y", modeY, specified);

      /** Used values, both edges, read before anything is written. */
      const originX = { start: insetOf("left"), end: insetOf("right") };
      const originY = { start: insetOf("top"), end: insetOf("bottom") };

      /**
       * Hoisted for the same reason as the unit, and because a stable basis is what
       * keeps a `%` far edge from drifting frame to frame. An absolutely positioned
       * child moving inside the frame cannot reflow it, so one read is enough.
       */
      const frameRect = frame?.getBoundingClientRect();
      const frameWidth = frameRect?.width ?? 0;
      const frameHeight = frameRect?.height ?? 0;

      /**
       * Only a `start` axis can reach these, and the answer cannot change: a
       * mid-drag write on that path never touches the far edge.
       */
      const clearAnchorX = competingAnchor(target, "x");
      const clearAnchorY = competingAnchor(target, "y");

      const dragger = (options.dragger ?? {}) as Record<string, unknown>;
      dragger.container = canvasBody();
      dragger.onStart = (event: unknown) => {
        (options.onStart as ((data: unknown) => void) | undefined)?.({
          target,
          parent: target.parent(),
          index: target.index(),
          event,
        });
      };
      dragger.getPosition = () => {
        const left = insetOf("left");
        const top = insetOf("top");
        return {
          x: Number.isFinite(left) ? left : el.offsetLeft,
          y: Number.isFinite(top) ? top : el.offsetTop,
        };
      };
      options.dragger = dragger;

      /**
       * The normalizer: the constraint's numbers, and nothing but edges.
       *
       * `setPosition` hard-codes px and would otherwise pass `position`, `width` and
       * `height` straight through — see override 1. What replaces it is
       * `dragConstraintStyleFor`, so the canvas writes the same declarations the
       * constraint pad does instead of flattening every mode to a `left`/`top` pin
       * ([ADR 0042]). Converting to a percentage of the frame is still what makes a
       * position survive a viewport change, and is still decided by the authored
       * unit — now read off the edge each mode actually pins.
       *
       * Mid-drag and final emit the **same** declarations, deliberately. The cheaper
       * alternative — write `left` per frame and the whole constraint once on
       * release — is not available: writing `left` on an element whose rule still
       * says `right: 40px` leaves it over-constrained with `width: auto`, so the
       * browser honours both edges and visibly *stretches* the box under the cursor
       * for the whole gesture.
       *
       * `partial` is GrapesJS's own flag for a mid-drag write, and preserving it is
       * what keeps a whole drag to **one** undo entry: `avoidStore` suppresses
       * registration for every intermediate write, and the terminal one lands
       * carrying the pre-drag state as its `before`.
       */
      options.addStyle = ({
        component,
        styles,
        partial,
      }: {
        component: Component;
        styles: Record<string, unknown>;
        partial: boolean;
      }) => {
        const left = parseFloat(String(styles.left ?? ""));
        const top = parseFloat(String(styles.top ?? ""));
        if (!Number.isFinite(left) || !Number.isFinite(top)) return;

        // Shallow-merged rather than combined: the two axes share no property name
        // by construction — x is left/right/margin-inline, y is top/bottom/…block.
        const style = {
          ...dragConstraintStyleFor({
            axis: "x",
            mode: modeX,
            start: left,
            origin: originX,
            frameSize: frameWidth,
            unit: unitX,
            partial,
            clearAnchor: clearAnchorX,
          }),
          ...dragConstraintStyleFor({
            axis: "y",
            mode: modeY,
            start: top,
            origin: originY,
            frameSize: frameHeight,
            unit: unitY,
            partial,
            clearAnchor: clearAnchorY,
          }),
        };

        // A doubly-centred element has nothing to write on either axis. An empty
        // `addStyle` on the terminal call would still mint an undo entry for a
        // gesture that changed nothing.
        if (!Object.keys(style).length) return;

        component.addStyle(style, { avoidStore: partial });
      };
    },
  );

  // ---------------------------------------------------------------------------
  // Per-element chrome (Pattern C: the DOM, never the model)
  // ---------------------------------------------------------------------------

  const pending = new Set<Component>();
  let flushQueued = false;

  /**
   * Stamp the verdict on the element itself.
   *
   * **Pattern C** ([ADR 0024]): `el.setAttribute`, never `addAttributes`. A model
   * write would land in the saved project, in the published HTML, in the
   * SelectorManager and in the undo stack — one history entry per selection change,
   * for something that means nothing outside the editor.
   *
   * Deferred to a microtask because `ComponentView.updateAttributes` calls
   * `__clearAttributes()` and strips *everything* off the element before writing the
   * model's own attributes back. Stamping synchronously inside a handler that
   * precedes that render loses the stamp. `plugins/EmptyState` is the reference for
   * the whole dance.
   */
  const flush = (): void => {
    flushQueued = false;
    const batch = [...pending];
    pending.clear();

    const frames = new Set<HTMLElement>();

    for (const component of batch) {
      const el = elementOf(component);
      if (!el?.isConnected) continue;

      el.removeAttribute(DRAG_ATTR);
      el.removeAttribute(DRAG_LABEL_ATTR);
      el.removeAttribute(FRAME_ATTR);

      if (!isOn()) continue;

      /*
       * An attribute-freeform container wears the frame hairline even before it
       * has a free child — the mode was chosen, and a canvas that shows nothing
       * for it reads as a toggle that did not work ([ADR 0047]).
       */
      const attributes = component.getAttributes?.() as
        | Record<string, unknown>
        | undefined;
      if (attributes && attributes[FREEFORM_ATTR] != null) frames.add(el);

      const verdict = verdictFor(component);
      if (verdict.ok) {
        el.setAttribute(DRAG_ATTR, "free");
        const frame = el.offsetParent;
        if (frame?.nodeType === 1) frames.add(frame as HTMLElement);
      } else if (verdict.reason === "not-positioned") {
        /*
         * Which gesture a static element gets depends on its container
         * ([ADR 0047]). In a freeform one the drag converts it — "auto", with the
         * hint. In a layout one the drag is a plain flow reorder — "flow", no
         * label and no CSS rule of its own: the Sorter's insertion placeholder is
         * the mid-drag affordance, and the value exists so a test can assert the
         * routing without performing a drag.
         */
        if (inFreeformContainer(component)) {
          el.setAttribute(DRAG_ATTR, "auto");
          el.setAttribute(DRAG_LABEL_ATTR, AUTO_FREE_LABEL);
        } else {
          el.setAttribute(DRAG_ATTR, "flow");
        }
      } else {
        el.setAttribute(DRAG_ATTR, verdict.reason);
        el.setAttribute(DRAG_LABEL_ATTR, REFUSAL_LABEL[verdict.reason]);
      }
    }

    // After the loop, so a frame that is itself in the batch cannot have its own
    // hairline cleared by a later iteration.
    frames.forEach((frame) => frame.setAttribute(FRAME_ATTR, ""));
  };

  const schedule = (component?: Component | null): void => {
    if (!component) return;
    pending.add(component);
    if (flushQueued) return;
    flushQueued = true;
    queueMicrotask(flush);
  };

  const scheduleTree = (component: Component): void => {
    schedule(component);
    component.components().forEach(scheduleTree);
  };

  /**
   * Re-stamp the whole tree.
   *
   * Needed after `canvas:frame:load` for the reason `plugins/EmptyState` and
   * `plugins/ScrollSnap` both give: a device switch rebuilds the frame and nothing
   * view-only survives it. The mode itself *does* survive — `Commands.active` is not
   * in the frame — which is exactly why the DOM has to be brought back into line
   * with it.
   */
  const refreshAll = (): void => {
    const wrapper = editor.getWrapper();
    if (wrapper) scheduleTree(wrapper);
  };

  const clearAll = (): void => {
    canvasDoc()
      ?.querySelectorAll(
        `[${DRAG_ATTR}], [${DRAG_LABEL_ATTR}], [${FRAME_ATTR}]`,
      )
      .forEach((el) => {
        el.removeAttribute(DRAG_ATTR);
        el.removeAttribute(DRAG_LABEL_ATTR);
        el.removeAttribute(FRAME_ATTR);
      });
  };

  editor.Commands.add(FREE_POSITION_COMMAND, {
    run() {
      canvasBody()?.setAttribute(FREEPOS_ATTR, "");
      refreshAll();
    },
    stop() {
      canvasBody()?.removeAttribute(FREEPOS_ATTR);
      clearAll();
    },
  });

  /**
   * Arrow-key nudging — a 1px drag from the keyboard ([ADR 0045]).
   *
   * Registered here rather than in `General`, because the handler needs this
   * closure's gates — the mode, the verdict, the anchor check — and because
   * registering in the plugin auto-scopes the bindings to the editors that have
   * designer mode at all.
   *
   * What the gate refuses, the keypress leaves alone: **no auto-free on a nudge.**
   * A drag converting a static element is a visible gesture; a keypress doing it
   * would be an invisible surprise, so only `verdict.ok` elements move. Text-entry
   * gating comes free from the keymap gate ([ADR 0035]) — arrows inside a Style
   * panel field keep stepping the field, never the canvas.
   *
   * Each press is one undo entry (`nudge.ts` says why coalescing was deferred).
   * `prevent: true` so a nudge does not also scroll the canvas; the honest cost —
   * arrows never scroll the canvas while a non-text element has focus in a
   * designer editor — is recorded in `RISKS.md {#arrow-keys-claimed-in-designer-mode}`.
   */
  const nudge = (direction: NudgeDirection, big: boolean): void => {
    if (!isOn()) return;
    const target = editor.getSelected();
    if (!target || editor.getSelectedAll().length > 1) return;
    if (!verdictFor(target).ok) return;

    const el = elementOf(target);
    const win = el?.ownerDocument?.defaultView;
    const frame = el?.offsetParent as HTMLElement | null;
    if (!el || !win || !frame) return;

    const inset = (prop: "left" | "top" | "right" | "bottom"): number => {
      const value = parseFloat(win.getComputedStyle(el)[prop] ?? "");
      return Number.isFinite(value) ? value : Number.NaN;
    };

    const axis = nudgeAxis(direction);
    const specified = specifiedStyles(target);
    const mode = readConstraint(axis, specified);
    const frameRect = frame.getBoundingClientRect();

    const style = nudgeStyleFor({
      axis,
      delta: nudgeDelta(direction, big),
      mode,
      origin:
        axis === "x"
          ? { start: inset("left"), end: inset("right") }
          : { start: inset("top"), end: inset("bottom") },
      frameSize: axis === "x" ? frameRect.width : frameRect.height,
      unit: constraintUnitFor(axis, mode, specified),
      clearAnchor: mode === "start" && competingAnchor(target, axis),
    });

    // A centred axis, or a far edge that could not be measured: nothing honest
    // to write, and an empty `addStyle` would still mint an undo entry.
    if (!Object.keys(style).length) return;

    target.addStyle(style);
    editor.trigger("component:styleUpdate", target, { style });
  };

  const NUDGE_DIRECTIONS: NudgeDirection[] = ["left", "right", "up", "down"];
  for (const direction of NUDGE_DIRECTIONS) {
    // ⚠️ `srg:` prefixed — `Keymaps.add` under a core id silently removes the
    // core one at `onLoad`, the trap `General/grapesjs-plugin.tsx` documents.
    editor.Keymaps.add(
      `srg:nudge-${direction}`,
      direction,
      () => nudge(direction, false),
      { prevent: true },
    );
    editor.Keymaps.add(
      `srg:nudge-${direction}-big`,
      `shift+${direction}`,
      () => nudge(direction, true),
      { prevent: true },
    );
  }

  /**
   * Designer mode is the **default** ([ADR 0045]).
   *
   * On `load`, which is the earliest moment a command can meaningfully run — and
   * an event a *headless* editor never fires, because `ready` needs `readyCanvas`
   * and headless renders no canvas. That asymmetry is a feature: the render path
   * and every headless test are untouched by construction, and the scope is the
   * editors that carry this plugin (template and block; the invitation set does
   * not include it).
   *
   * No persistence, deliberately: the mode is the editor's identity now, and
   * toggling it off is a per-session escape hatch for flow work — remembering the
   * escape would make the default quietly stop being one.
   */
  editor.on("load", () => {
    if (!editor.Commands.isActive(FREE_POSITION_COMMAND)) {
      editor.runCommand(FREE_POSITION_COMMAND);
    }
  });

  editor.on("canvas:frame:load", () => {
    if (!isOn()) return;
    canvasBody()?.setAttribute(FREEPOS_ATTR, "");
    refreshAll();
  });

  editor.on("component:selected", schedule);
  editor.on("component:deselected", schedule);
  editor.on("component:mount", schedule);
  // `component:styleUpdate`, **not** `component:update:style`. The latter is a
  // real event name — `component:update:<prop>` fires for any prop change — but
  // `avoidInlineStyle` is on, so a style edit never touches the component's
  // `style` prop: it goes to the CssComposer. Listening there looks right, does
  // nothing, and would leave the verdict stale the moment somebody edited
  // `position` in the Style Manager.
  editor.on("component:styleUpdate", schedule);
  editor.on("device:select", refreshAll);
  editor.on("component:drag:end", (data: { target?: Component }) =>
    schedule(data?.target),
  );

  // ---------------------------------------------------------------------------
  // The action
  // ---------------------------------------------------------------------------

  /**
   * Delegated to `./free-position-gate` so the canvas indicator, which cannot
   * reach into this closure, asks the *same* question rather than a second copy
   * of it that can drift.
   */
  const canFreePositionNow = (component: Component): boolean =>
    gateCanFreePositionNow(editor, component);

  /**
   * Make the selected component free, preparing its parent if it has to.
   *
   * ⚠️ **`noStop: true`, and no `stop()`.** GrapesJS treats a command as stateful
   * unless told otherwise: `callRun` writes `Commands.active[id]` *after* `run`
   * returns and `isActive` is a `hasOwnProperty` check, so the key lands whatever the
   * run returned and the next `runCommand` is swallowed in silence. See the long note
   * in `plugins/Box/grapesjs-plugin.ts` — every one-shot command in this repo needs
   * it.
   *
   * ## Why this seeds coordinates rather than only flipping `position`
   *
   * Because `position: absolute` on its own is a trap. The element leaves flow with
   * no `left`/`top` at the media being edited, so the first drag would have nothing
   * to start from and GrapesJS would begin it from `(0, 0)`. Seeding the measured
   * offset means the element does not move at the moment it is freed, which is the
   * only behaviour that reads as non-destructive.
   *
   * ## Why it may write a height on the parent
   *
   * A frame whose children are *all* out of flow has no intrinsic height and
   * collapses to nothing. Two canvas-only rules hide that in the editor — the
   * `position: relative` and `min-height: 56px` in `EMPTY_STATE_CSS` — and both are
   * absent from `HEADLESS_RENDER_OPTIONS`, so relying on either ships a design that
   * looks right here and collapses on the published page. `aspect-ratio` rather than
   * a pixel height is what keeps the frame proportional, and therefore what makes a
   * percentage coordinate mean the same thing at every width.
   *
   * Both writes are ordinary designer declarations: visible in the Style Manager,
   * undoable, published. [ADR 0022] governs what an *affordance* emits behind the
   * designer's back; this is the designer saying "this box is the frame", through a
   * button they pressed.
   */
  editor.Commands.add(FREE_POSITION_ELEMENT_COMMAND, {
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const target = options?.component ?? em.getSelected();
      if (!target) return;

      const parent = target.parent();
      const el = elementOf(target);
      if (!parent || !el || !canFreePositionNow(target)) return;

      const parentEl = elementOf(parent);
      const win = el.ownerDocument?.defaultView;
      if (!parentEl || !win) return;

      const parentPosition = win.getComputedStyle(parentEl).position;
      const needsPosition =
        parentPosition === "static" || parentPosition === "";


      // One rect pair, read before anything is written — measuring after the parent
      // gains `position: relative` would measure the new layout, not the old one.
      const rect = el.getBoundingClientRect();
      const parentRect = parentEl.getBoundingClientRect();

      /*
       * ⚠️ `needsHeight` is unconditional, and a measured bug is why. It used to be
       * `inFlowSiblings === 0` — "only when the frame would collapse to zero". But
       * a partial collapse is just as fatal: freeing one of three children shrinks
       * the parent by that child's extent, and the `%` top/height *just written*
       * resolve against the shrunken height — measured, the freed element rose
       * 29.7px and lost 40% of its height in the same frame. The ratio pins the
       * parent at its rendered proportions; content taller than the ratio still
       * stretches it, and an explicit height still beats it, so it never clips.
       */
      const frameStyle = frameStyleFor({
        needsPosition,
        needsHeight: true,
        width: parentRect.width,
        height: parentRect.height,
      });

      const elementStyle = elementStyleFor({
        left: rect.left - parentRect.left,
        top: rect.top - parentRect.top,
        width: rect.width,
        // Text keeps a content-driven height; everything else keeps its exact
        // rendered one — `snapshotsHeight` owns that judgement ([ADR 0047]).
        height: snapshotsHeight((target.get("type") as string) ?? "")
          ? rect.height
          : undefined,
        frameWidth: parentRect.width,
        frameHeight: parentRect.height,
      });

      /*
       * ⚠️ One ⌘Z for the pair — via **magic fusion**, not `um.stop()`.
       *
       * The old framing (`um.stop()` around the parent write) was measured wrong:
       * backbone-undo's `addToStack` begins `if (stack.track && …)`, so a write
       * while tracking is stopped is **never recorded** — the parent's
       * `relative`/`aspect-ratio` silently survived undo. What actually
       * coalesces is `magicFusionIndex`: every tracked action in one synchronous
       * callstack shares an index (it advances per macrotask via `_.defer`), and
       * `UndoManager.undo(all)` defaults `all = true` — `core:undo` calls it
       * bare. Two synchronous `addStyle`s are already one ⌘Z, and now the undo
       * genuinely un-frames the parent too.
       */
      if (Object.keys(frameStyle).length) parent.addStyle(frameStyle);
      target.addStyle(elementStyle);

      em.select(target);
      schedule(target);
      schedule(parent);
    },
  });

  /**
   * The Freeform container toggle's command ([ADR 0047]).
   *
   * ON converts every in-flow element child at once — the same measured
   * conversion the per-element switch runs, planned by the pure `freeformOnPlan`
   * from rects **all read before the first write**: converting child 1 removes it
   * from flow and reflows children 2..N, so lazy measurement would place every
   * later child against a layout that no longer exists. OFF returns every
   * absolutely-positioned child to flow with the per-element OFF write; the
   * parent's `relative`/`aspect-ratio` are left alone — they are ordinary
   * visible declarations, and other arrangements may depend on them.
   *
   * The whole batch is one ⌘Z by magic fusion (see the note above): styles,
   * children and the attribute all land in one synchronous callstack.
   */
  editor.Commands.add(FREEFORM_CONTAINER_COMMAND, {
    noStop: true,
    run(em, _sender, options?: { component?: Component; on?: boolean }) {
      const container = options?.component ?? em.getSelected();
      const el = container ? elementOf(container) : undefined;
      const win = el?.ownerDocument?.defaultView;
      if (!container || !el || !win) return;

      const childComponents = container
        .components()
        .filter((child: Component) => !!elementOf(child));

      if (options?.on === false) {
        for (const child of childComponents) {
          const childEl = elementOf(child)!;
          if (win.getComputedStyle(childEl).position !== "absolute") continue;
          const style = freePositionOffStyleFor();
          child.addStyle(style);
          editor.trigger("component:styleUpdate", child, { style });
          schedule(child);
        }
        container.removeAttributes([FREEFORM_ATTR]);
        schedule(container);
        return;
      }

      // ON: measure everything, then write.
      const parentRect = el.getBoundingClientRect();
      const measured = childComponents.map((child: Component) => {
        const childEl = elementOf(child)!;
        const rect = childEl.getBoundingClientRect();
        return {
          component: child,
          child: {
            type: (child.get("type") as string) ?? "",
            position: win.getComputedStyle(childEl).position,
            left: rect.left - parentRect.left,
            top: rect.top - parentRect.top,
            width: rect.width,
            height: rect.height,
          },
        };
      });

      const plan = freeformOnPlan(
        {
          position: win.getComputedStyle(el).position,
          width: parentRect.width,
          height: parentRect.height,
        },
        measured.map((entry) => entry.child),
      );

      if (Object.keys(plan.frameStyle).length) container.addStyle(plan.frameStyle);
      measured.forEach((entry, index) => {
        const style = plan.childStyles[index];
        if (!style) return;
        entry.component.addStyle(style);
        editor.trigger("component:styleUpdate", entry.component, { style });
        schedule(entry.component);
      });

      container.addAttributes({ [FREEFORM_ATTR]: "true" });
      schedule(container);
    },
  });

  /**
   * ⚠️ **No toolbar button.** `FREE_POSITION_ELEMENT_COMMAND` used to be
   * appended to — and removed from — the selection's toolbar, because this
   * answer changes constantly: the mode is toggled, the device switched,
   * `position` edited, a block locked.
   *
   * The floating toolbar is gone (ADR 0028) and the action now lives in the
   * canvas indicator and the right-click menu, which ask
   * `canFreePositionNow` when they open. That is why the verdict moved out to
   * `./free-position-gate` — a surface outside this closure has to be able to
   * ask the same question rather than keep a second answer.
   */
};
