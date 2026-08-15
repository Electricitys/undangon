import type { Editor, Plugin as GjsPlugin } from "grapesjs";
import { srgAnimRuntime, runtimeConfig } from "../../animation/runtime";
import { ANIM_RUNTIME_ATTR } from "../../animation/vocabulary";

/**
 * Animation on the editor canvas.
 *
 * ## Why this plugin is editor-only, and why it is only two commands
 *
 * A published page gets its stylesheet and its runtime from
 * `render-public-project.tsx`, which derives both from the rendered markup the
 * same way it derives Tailwind. Nothing here needs to run at render time, so
 * `environments` stays `["editor"]` — and, unusually for this codebase, that is
 * the *safe* value rather than the trap. There is no `getHtml`/`getCss` patch to
 * stack on top of the font picker's.
 *
 * The canvas stylesheet is not here either: it rides on the `canvasCss` editor
 * config in `constants/default-options.ts`, which `FrameView.renderBody` writes
 * into the frame on every render. Appending a `<style>` on `canvas:frame:load`
 * was tried first and did not survive that render.
 *
 * ## Nothing animates on the canvas unless a designer asks
 *
 * An entrance is an element paused at frame 0, which is the invisible one. If
 * animations ran on the canvas by default, half the presets would make an
 * element unselectable, undraggable and impossible to lay out — the one failure
 * mode that would sink the feature.
 *
 * The gate is the same one that keeps a published page safe: only
 * `data-anim-state` can hide anything, and only the runtime writes it. This
 * plugin never runs the runtime on the canvas except inside `anim:preview`, and
 * `anim:replay` writes the state itself for exactly one animation. So by default
 * every animated element sits at its final, fully visible state and nothing
 * drifts under the cursor.
 *
 * Every write here goes to the raw DOM through `component.getEl()` — never
 * through `addAttributes` or `addClass`. The model must not learn about any of
 * it, or a designer would find `data-anim-state="entering"` in their saved
 * document and one undo step per preview.
 */

/** Command ids. `core:preview` is taken — `provider.tsx` repurposes it. */
export const ANIM_REPLAY_COMMAND = "anim:replay";
export const ANIM_CLEAR_COMMAND = "anim:clear";
export const ANIM_PREVIEW_COMMAND = "anim:preview";

/** The lifecycle state each slot's preview puts the element into. */
const STATE_FOR_SLOT = {
  in: "entering",
  loop: "looping",
  out: "leaving",
} as const;

export type PreviewSlot = keyof typeof STATE_FOR_SLOT;

/** Runtime attributes to sweep off the canvas when a preview stops. */
const RUNTIME_ATTRS = [ANIM_RUNTIME_ATTR.state, "data-anim-off"];

export const GjsPluginAnimation: GjsPlugin = (editor: Editor) => {
  const canvasDocument = (): Document | undefined =>
    editor.Canvas.getDocument() as Document | undefined;

  /** Returns the canvas to its resting, fully visible, fully selectable state. */
  const clearCanvas = (): void => {
    const doc = canvasDocument();
    if (!doc) return;

    doc.documentElement.removeAttribute(ANIM_RUNTIME_ATTR.ready);
    for (const attribute of RUNTIME_ATTRS) {
      for (const el of Array.from(doc.querySelectorAll(`[${attribute}]`))) {
        el.removeAttribute(attribute);
      }
    }
  };

  const elementOf = (component: unknown): HTMLElement | undefined =>
    (
      (component ?? editor.getSelected()) as
        | { getEl?: () => HTMLElement | undefined }
        | undefined
    )?.getEl?.();

  /**
   * The pending settle for each element, so a new preview can cancel it.
   *
   * Without this, playing the entrance and then starting the loop a moment
   * later looks right for four seconds and then stops dead: the entrance's
   * settle timer is still armed, and when it fires it clears the state the loop
   * is running on. Every preview therefore cancels whatever the element had
   * scheduled before arming its own.
   */
  const pendingSettle = new WeakMap<HTMLElement, () => void>();

  const cancelSettle = (el: HTMLElement): void => {
    pendingSettle.get(el)?.();
    pendingSettle.delete(el);
  };

  /** Puts one element back to its resting, visible state. */
  const clearElement = (el: HTMLElement): void => {
    cancelSettle(el);
    el.removeAttribute(ANIM_RUNTIME_ATTR.state);
    el.removeAttribute("data-anim-off");
  };

  /**
   * Play one element's **chosen slot**.
   *
   * This is what makes the sliders usable: a duration you cannot see the result
   * of is a guessing game, so the panel calls it on every parameter change, for
   * whichever slot is being edited.
   *
   * A loop is the odd one out and the reason `slot` exists at all. It is
   * infinite, so there is no `animationend` to settle on and a one-shot "play"
   * button can never show it — it runs until something stops it, which makes the
   * loop's control a toggle rather than a button.
   *
   * It deliberately does not go through the runtime. The runtime resolves
   * options from attributes and would arm observers across the whole canvas,
   * when the designer asked about one element.
   */
  editor.Commands.add(ANIM_REPLAY_COMMAND, {
    run(
      _editor,
      _sender,
      options: { component?: unknown; slot?: PreviewSlot } = {},
    ) {
      const el = elementOf(options.component);
      if (!el) return;

      const slot = options.slot ?? "in";
      const doc = el.ownerDocument;
      doc.documentElement.setAttribute(ANIM_RUNTIME_ATTR.ready, "");

      // Whatever the last preview scheduled must not fire against this one.
      cancelSettle(el);

      // Resolve this element's custom properties through the *real* runtime, so
      // the canvas plays the duration, delay, distance and direction the panel
      // is showing. Skipping this left the stylesheet on its defaults — a typed
      // 6350ms speed played at 4s, which makes every control in the panel a
      // guess. `only` keeps it to one element and arms nothing.
      srgAnimRuntime(doc, runtimeConfig(), { only: el });

      // Clearing first is what makes a *replay* replay: re-setting an attribute
      // to the value it already holds restarts nothing.
      el.removeAttribute(ANIM_RUNTIME_ATTR.state);
      // Reading a layout property between the two writes forces the style
      // recalculation that makes the browser treat this as a new animation.
      void el.offsetWidth;
      el.setAttribute(ANIM_RUNTIME_ATTR.state, STATE_FOR_SLOT[slot]);

      // A loop has no end to settle on. It is stopped by `anim:clear`.
      if (slot === "loop") return;

      /**
       * Settling is on a timer as well as on `animationend`, and the timer is
       * the one that matters.
       *
       * `entering` holds an element at frame 0, which for every entrance preset
       * is invisible, and `leaving` ends there. If the event never arrives — a
       * background tab, a browser that is not compositing, an interrupted
       * animation — the element stays invisible on the canvas, which means
       * unselectable and undraggable. That is the single failure this feature
       * cannot afford, so it is not left to an event that is only *usually*
       * delivered.
       *
       * The cap comfortably exceeds the longest animation the panel can produce
       * (2s duration plus 2s delay).
       */
      const target = el;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const disarm = () => {
        clearTimeout(timer);
        target.removeEventListener("animationend", settle);
      };
      const settle = () => {
        disarm();
        pendingSettle.delete(target);
        target.removeAttribute(ANIM_RUNTIME_ATTR.state);
        target.removeAttribute("data-anim-off");
      };

      target.addEventListener("animationend", settle);
      timer = setTimeout(settle, 4500);
      pendingSettle.set(target, disarm);
    },
  });

  /** Stops a running preview — the loop toggle's off switch. */
  editor.Commands.add(ANIM_CLEAR_COMMAND, {
    run(_editor, _sender, options: { component?: unknown } = {}) {
      const el = elementOf(options.component);
      if (el) clearElement(el);
      else clearCanvas();
    },
  });

  /**
   * Play the whole page, the way a guest will see it.
   *
   * A `run`/`stop` toggle rather than a one-shot, because loops and scroll
   * triggers only mean anything over time. Selecting anything stops it, so a
   * designer can never be stranded looking at a half-faded element they cannot
   * click.
   */
  let disposePreview: (() => void) | null = null;

  editor.Commands.add(ANIM_PREVIEW_COMMAND, {
    run() {
      const doc = canvasDocument();
      if (!doc) return;

      disposePreview?.();
      clearCanvas();
      editor.select(undefined);
      disposePreview = srgAnimRuntime(doc, runtimeConfig()) ?? null;
    },
    stop() {
      // Disconnect *before* clearing: a live IntersectionObserver would happily
      // re-stamp the elements we are about to un-stamp, and the designer would
      // be left looking at an element they cannot click.
      disposePreview?.();
      disposePreview = null;
      clearCanvas();
    },
  });

  editor.on("component:selected", () => {
    if (editor.Commands.isActive(ANIM_PREVIEW_COMMAND)) {
      editor.Commands.stop(ANIM_PREVIEW_COMMAND);
      return;
    }
    // A loop toggled on for the previously selected element would otherwise keep
    // running with no visible control attached to it.
    clearCanvas();
  });
};
