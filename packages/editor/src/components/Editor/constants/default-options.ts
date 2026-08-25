import { EditorConfig } from "grapesjs";
import { buildAnimationCss } from "../../../animation/animation-css";
import { PRESETS } from "../../../animation/vocabulary";
// The CSS module directly, never `plugins/EmptyState` — that barrel pulls in the
// GrapesJS init fn, and this file is on the headless render path.
import { EMPTY_STATE_CSS } from "../../../plugins/EmptyState/empty-state-css";
import { SCROLL_SNAP_CANVAS_CSS } from "../../../plugins/ScrollSnap/scroll-snap-css";
import { LOADER_CANVAS_CSS } from "../../../plugins/LoadingScreen/loader-canvas-css";
// The module directly rather than `layout`, for the reason given above the
// EmptyState import: that barrel is fine, but keeping the pattern consistent
// makes it obvious which of these are on the headless path and which are not.
import { FRAME_CANVAS_CSS } from "../../../layout/frame-canvas-css";
import { VIDEO_CANVAS_CSS } from "../../../plugins/VideoEmbed/video-canvas-css";
import { FREE_POSITION_CANVAS_CSS } from "../../../plugins/FreePosition/free-position-canvas-css";
import { DROP_PREVIEW_CANVAS_CSS } from "../../../plugins/DropPreview/drop-preview-canvas-css";
import { CANVAS_HOVER_CSS } from "../canvas-hover-css";
import { NOT_TEXTABLE } from "../../../plugins/General/hotkeys";
import { buildLottieCss } from "../../../lottie/lottie-css";
import { DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG } from "./default-undangon-style-manager-config";
import { DEFAULT_DEVICE_ID, EDITOR_DEVICES } from "./devices";

/**
 * The animation stylesheet for the editor canvas.
 *
 * **The whole vocabulary, not just what is on the page.** A published page ships
 * only the presets it uses; the canvas cannot, because the designer is one
 * dropdown away from any of the others and expects to see the result at once.
 *
 * It rides on `canvasCss` rather than being appended to the iframe head by the
 * plugin. `FrameView.renderBody` writes this string into the frame on **every**
 * render, so it survives a page switch or an undo remount for free — whereas a
 * `<style>` appended on `canvas:frame:load` has to win a race with the same
 * render and, in practice, did not.
 *
 * Deliberately absent from `HEADLESS_RENDER_OPTIONS`: a published page gets its
 * CSS from `collectAnimationAssets`, which emits only what that page uses.
 */
const CANVAS_ANIMATION_CSS = buildAnimationCss(
  PRESETS.map((preset) => preset.id),
);

/**
 * The Lottie block's stylesheet for the editor canvas.
 *
 * **The same sheet the published page gets**, not a canvas variant — unlike
 * animation, whose canvas copy carries the whole preset vocabulary, and unlike
 * scroll snap and the loading screen, whose canvas copies deliberately dismantle
 * the published behaviour so the thing can be designed. There is nothing here to
 * dismantle: the rules are the block's layout, and a second copy would be a
 * second thing to drift.
 *
 * Without it the block collapses to the height of its poster — a ~17 px sliver
 * with no `position: relative`, effectively unselectable — because the rule that
 * reserves its box lives in this sheet and a published page gets it from
 * `collectLottieAssets`. A designer would drop the block and find nothing there.
 */
const CANVAS_LOTTIE_CSS = buildLottieCss();

export const DEFAULT_EDITOR_OPTIONS: EditorConfig = {
  // All ten sheets ride here for the same reason, and all ten are absent from
  // `HEADLESS_RENDER_OPTIONS` — which is what keeps any of them off a published
  // page.
  canvasCss: `${CANVAS_ANIMATION_CSS}\n${EMPTY_STATE_CSS}\n${SCROLL_SNAP_CANVAS_CSS}\n${LOADER_CANVAS_CSS}\n${CANVAS_LOTTIE_CSS}\n${FRAME_CANVAS_CSS}\n${VIDEO_CANVAS_CSS}\n${FREE_POSITION_CANVAS_CSS}\n${DROP_PREVIEW_CANVAS_CSS}\n${CANVAS_HOVER_CSS}`,

  /**
   * ## The canvas draws no per-element chrome
   *
   * Both of these remove something GrapesJS draws next to whatever you hover or
   * select, and both are replaced by `components/Canvas/canvas-indicator.tsx`
   * plus the canvas right-click menu — one label and one action list, in fixed
   * places. See ADR 0028.
   *
   * `showToolbar: false` is the supported switch for the floating toolbar and
   * removes nothing else. **Dragging is unaffected**: `ComponentView` binds
   * `dragstart` on every element it stamps `draggable="true"`, so elements are
   * dragged directly rather than by a handle.
   */
  showToolbar: false,
  storageManager: false,
  selectorManager: { componentFirst: true },
  assetManager: {
    custom: {
      open: () => {},
      close: () => {},
    },
  },
  styleManager: {
    custom: true,
    clearProperties: true,
    sectors: [...(DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG["sectors"] as any)],
    showComputed: false,
  },
  undoManager: {
    trackSelection: false,
  },
  parser: {
    optionsHtml: {
      allowScripts: true,
    },
  },
  canvas: {
    /**
     * ⚠️ **`hover` only. Never add `select` here.**
     *
     * `hover` disables the name badge (and, unavoidably, the hover highlighter —
     * `CANVAS_HOVER_CSS` redraws it). `select` would additionally stop
     * `gjs-selected` being applied *inside the frame*, and two first-party
     * sheets are keyed on that class: designer mode's dashed refusal outline and
     * its `::after` refusal label (`FreePosition/free-position-canvas-css.ts`),
     * and EmptyState's "Drop into …" label. Both would go dark silently, which
     * is why `default-options.test.ts` asserts the key is absent.
     */
    customSpots: { hover: true },
    /**
     * The selectors that do **not** silence a keyboard shortcut while focused.
     *
     * ⚠️ Supplying this option *replaces* GrapesJS' own list rather than adding to
     * it — `NOT_TEXTABLE` re-lists the four defaults for exactly that reason. It
     * exists so a focusable panel element can opt out of the keymap gate; see
     * `plugins/General/hotkeys.ts` and [ADR 0035].
     */
    notTextable: [...NOT_TEXTABLE],
    styles: ["/editor-style.css"],
    scripts: [
      // "/tailwind_browser@4.1.18.js",
      "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"
    ],
  },
  /**
   * Suppress GrapesJS' own snap-guide labels, on both drag paths.
   *
   * ⚠️ **This turns something off, not on.** Core passes `guidesInfo: 1` itself —
   * `tlb-move` does, and so does `Droppable.handleDragEnter` — so its
   * `.gjs-guide-info` labels have been rendering on every drag all along, styled by
   * the CDN stylesheet the provider loads. `skipGuidesRender` guards
   * `renderSingleGuideInfo` and **not** the `dmode:active` trigger, which is what
   * lets `plugins/SnapGuides` take every number and draw its own.
   *
   * Declared here rather than in `FreePosition`'s hook so it covers the block-drop
   * path too: two visual languages for one behaviour is worse than either. Note the
   * value must be a **function that transforms options** — `Commands.run` does
   * `options = defaultOptions[id].run(options)`, not a merge.
   */
  commands: {
    defaultOptions: {
      "core:component-drag": {
        // Passed through untouched when absent: `ComponentDragOpts.target` is
        // required, so spreading a `{}` fallback would widen it to optional.
        run: (options) =>
          options ? { ...options, skipGuidesRender: true } : options,
      },
    },
  },
  // See `constants/devices.ts` — the mobile-first rationale lives with the list.
  mediaCondition: "min-width",
  deviceManager: {
    default: DEFAULT_DEVICE_ID,
    devices: EDITOR_DEVICES,
  },
  telemetry: false,
  avoidDefaults: true,
};

/**
 * Headless-safe subset of {@link DEFAULT_EDITOR_OPTIONS} for `grapesjs.init({ headless: true })`
 * in preview/production render (see `render/render-project-data.ts`).
 *
 * Intentionally excludes browser-only config: `canvas` (the `/editor-style.css` +
 * Tailwind-CDN scripts), `deviceManager`, `styleManager` (custom sectors) and
 * `assetManager.custom`. Dropping `styleManager` is what keeps the font plugin
 * headless-safe — with no "Typography" sector registered, its StyleManager
 * lookup no-ops instead of trying to render a view that doesn't exist headless.
 */
export const HEADLESS_RENDER_OPTIONS: EditorConfig = {
  storageManager: false,
  // Nothing here *reads* it — `getCss` emits each rule's stored `mediaText`
  // verbatim, and `sortMediaObject` decides mobile-first ordering by inspecting
  // the query strings rather than the config. It is here so that a runtime
  // plugin which writes a style without an explicit `mediaText` agrees with the
  // editor about which end of the cascade it landed on.
  mediaCondition: 'min-width',
  selectorManager: { componentFirst: true },
  parser: {
    optionsHtml: {
      allowScripts: true,
    },
  },
  telemetry: false,
  avoidDefaults: true,
};
