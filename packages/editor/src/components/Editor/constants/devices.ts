import type { DeviceProperties } from "grapesjs";

/**
 * The canvas viewports, and the breakpoints they write.
 *
 * ## Mobile-first, and that is a change of convention
 *
 * GrapesJS writes every Style Manager edit into `em.getCurrentMedia()`, which is
 * `(<mediaCondition>: <the selected device's widthMedia>)`. The stock condition
 * is `max-width`; combined with a phone as the default device that meant every
 * rule anyone ever wrote landed in `@media (max-width: 599px)` and applied to
 * nobody holding a laptop — a design that looked right on the 375px canvas and
 * published half-styled. `render/normalize-legacy-media.ts` repairs the
 * documents saved that way; this list is why it never happens again.
 *
 * With `mediaCondition: "min-width"` and a phone carrying **no** `widthMedia`,
 * the phone design is the unconditional base and the larger viewports are
 * overrides on top. That is what `spec/editor-spec.ts` already tells the
 * generator to do, and what the Tailwind `md:` classes on the canvas have always
 * done. `CssGenerator.sortMediaObject` sorts ascending as soon as every query is
 * `min-width`, so the cascade comes out in the right order for free.
 *
 * Renaming the ids is safe: the project JSON never stores devices —
 * `spec/editor-spec.ts` forbids a `devices` key outright.
 *
 * ## Two properties of this list are load-bearing
 *
 * - **Every device declares an explicit `height`.** `100dvh` inside the canvas
 *   iframe resolves to it, which is what makes a snap deck a pixel-accurate
 *   stack of device-height panels rather than an approximation
 *   (`plugins/ScrollSnap/scroll-snap-css.ts`) and what gives the loading screen
 *   a box to fill (`plugins/LoadingScreen/loader-canvas-css.ts`). A device
 *   without one silently breaks both.
 * - **The default is a phone.** `plugins/ScrollSnap/grapesjs-plugin.ts` argues a
 *   known product gap away on exactly that basis.
 *
 * The order here is the order the switcher renders, narrowest first, with
 * `responsive` last because it is a mode rather than a size.
 */
export const EDITOR_DEVICES: DeviceProperties[] = [
  {
    name: "Mobile",
    id: "mobile",
    width: "390px", // iPhone 15/14/13 CSS width
    height: "844px",
    // Empty on purpose: the phone design is the base, not a breakpoint.
    widthMedia: "",
    priority: 1,
  },
  {
    name: "Tablet",
    id: "tablet",
    width: "834px", // iPad Air portrait
    height: "1194px",
    widthMedia: "768px",
    priority: 2,
  },
  {
    name: "Laptop",
    id: "laptop",
    width: "1280px",
    height: "800px",
    widthMedia: "1024px",
    priority: 3,
  },
  {
    /**
     * The odd one: percentage sizes rather than pixels, so the frame fills the
     * canvas column and the drag handle in `components/Canvas/canvas-resizer.tsx`
     * sets the width instead. `FrameWrapView.__handleSize` writes a string size
     * straight onto `style`, so `"100%"` reaches the element intact.
     *
     * Because the canvas is a real iframe, dragging it fires **real** media
     * queries and re-runs the Tailwind browser JIT inside the frame — the
     * `min-width` rules above and every `md:` class respond live.
     *
     * It carries no `widthMedia` on purpose. A rule written mid-drag has to land
     * at base; keying it to whatever width the handle happened to be at would
     * mint a breakpoint nobody chose.
     */
    name: "Responsive",
    id: "responsive",
    width: "100%",
    height: "100%",
    widthMedia: "",
    priority: 4,
  },
];

/** The viewport the editor opens on. See "the default is a phone" above. */
export const DEFAULT_DEVICE_ID = "mobile";

/**
 * The fluid viewport, named because three separate places have to agree on it:
 * the switcher, the drag handle, and `plugins/CanvasViewport` — which must not
 * auto-fit while it is selected, or every drag frame re-zooms and the width you
 * set is not the width you see.
 */
export const RESPONSIVE_DEVICE_ID = "responsive";
