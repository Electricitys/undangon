/**
 * The class arithmetic for a snap deck, as pure functions of the trait state.
 *
 * Split out of `grapesjs-plugin.ts` the way `EmptyState/rules.ts` is, for the same
 * reason: this package's vitest runs in a **node** environment with no jsdom, and
 * these are the parts worth testing without standing up an editor at all.
 *
 * ## Families, not a class list
 *
 * The naive implementation of "recompute the classes" is
 * `component.set("class", buildClasses(state))`, and it deletes everything the
 * designer added — every `bg-rose-50`, every `pt-12`, every utility they typed into
 * the Style Manager. Instead each derived class belongs to a **family** that knows
 * (a) which classes it owns and (b) which one it wants right now. Reconciling a
 * family removes only its own stale members and adds its wanted one; anything
 * matched by no family is somebody else's and is never touched.
 *
 * This generalises the `GRID_COLS_RE` idiom in `Columns/grapesjs-plugin.ts`, which
 * does exactly this for a single family. Matching by pattern rather than by
 * "remove the previous value" matters for the same reason it does there: the
 * previous value is unreliable across an undo, a paste, or a hand-edited class
 * list, and an element carrying two members of one family at once is a bug you
 * cannot see in the Style Manager.
 *
 * ## ⚠️ The families of the two models must stay disjoint
 *
 * A panel's class list is written by **both** models: the container owns the
 * snap-stop and the height, the panel owns its own alignment. That is safe only
 * because no family appears on both sides. Add `snap-start` to a container family
 * and every per-panel alignment silently resets the next time anyone touches the
 * container. `scroll-snap.test.ts` pins it.
 */

export const PORT_CLASS = "srg-snap";
export const PANEL_CLASS = "srg-snap-panel";

export type SnapAxis = "y" | "x";
export type SnapHeight = "viewport" | "fixed";
export type SnapStrictness = "mandatory" | "proximity";
export type SnapAlign = "start" | "center" | "end";

export type SnapState = {
  axis: SnapAxis;
  snapHeight: SnapHeight;
  heightPx: number;
  strictness: SnapStrictness;
  stopAlways: boolean;
  hideScrollbar: boolean;
};

/**
 * Always present on a port, and in no family.
 *
 * Being family-less is the point: a designer who also types `relative` into the
 * Style Manager must not lose it when a trait changes — nothing ever *removes*
 * one of these.
 *
 * They are **re-asserted on every sync, not just set in `defaults`.** A node that
 * brings its own `attributes.class` replaces the type's default wholesale, and
 * `{ "type": "srg-comp-snap-panel-1", "attributes": { "class": "..." } }` is a
 * perfectly legal thing for a generator — or a paste — to produce. Losing
 * `shrink-0` that way is not cosmetic: it is the class that stops panels
 * shrinking to fit, so the deck silently collapses into one screen with nothing
 * to scroll. Losing `srg-snap-panel` breaks the port's `droppable` selector and
 * every rule in the canvas stylesheet at once.
 *
 * - **`flex` is not decoration.** The port has a *definite* height, so a panel's
 *   default `flex-shrink: 1` would shrink it to fit rather than overflow — the deck
 *   collapses into a single screen with no scrollbar and nothing to snap to.
 *   `flex` here plus `shrink-0` on each panel is what makes it a scroller at all.
 * - **`motion-reduce:snap-none` is deliberately not a trait.** Mandatory snap is
 *   most hostile to exactly the people who set that flag: a magnified viewport can
 *   land between two snap points and be dragged off whatever it was reading. Under
 *   reduced motion the deck degrades to an ordinary scroller with every panel
 *   present, in order — which is strictly better, and not a designer's call.
 */
export const PORT_PERMANENT_CLASSES = [
  PORT_CLASS,
  "flex",
  "relative",
  "motion-reduce:snap-none",
] as const;

/** Always present on a panel, in no family. See `shrink-0` above. */
export const PANEL_PERMANENT_CLASSES = [
  PANEL_CLASS,
  "relative",
  "w-full",
  "shrink-0",
] as const;

export const MIN_HEIGHT_PX = 120;
export const MAX_HEIGHT_PX = 2000;
export const DEFAULT_HEIGHT_PX = 480;

export const MIN_PANELS = 1;
export const MAX_PANELS = 12;
export const DEFAULT_PANELS = 3;

/**
 * A trait value is a user typing, so this is the only place that clamps.
 *
 * `select` traits hand their value back as a **string**, which is why everything
 * goes through `Number`. The non-finite branch is what stops `h-[abc]` reaching a
 * class list — a class Tailwind emits nothing for, and therefore a bug that is
 * invisible until somebody publishes.
 */
export const clampHeightPx = (value: unknown): number => {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return DEFAULT_HEIGHT_PX;
  return Math.min(MAX_HEIGHT_PX, Math.max(MIN_HEIGHT_PX, parsed));
};

export const clampPanels = (value: unknown): number => {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return DEFAULT_PANELS;
  return Math.min(MAX_PANELS, Math.max(MIN_PANELS, parsed));
};

/**
 * One family: the classes it owns, and the single one it wants (or `null` for
 * "none of them").
 */
export type ClassFamily<S> = {
  owns: (className: string) => boolean;
  want: (state: S) => string | null;
};

const oneOf =
  (...names: string[]) =>
  (className: string) =>
    names.includes(className);

/** `h-[480px]`, `min-h-[320px]` — any pixel height, so a stale one is findable. */
const arbitraryPx = (prefix: string) => {
  const pattern = new RegExp(`^${prefix}-\\[\\d+px\\]$`);
  return (className: string) => pattern.test(className);
};

/**
 * The scrollbar family has three members and is all-or-nothing, which the
 * one-class-per-family shape cannot express. It is reconciled separately.
 *
 * `[&::-webkit-scrollbar]:hidden` only reaches a published page because
 * `render/class-candidates.ts` entity-decodes the serialized markup — `getHtml()`
 * escapes the `&`, and Tailwind compiles nothing for `[&amp;…]`. Without that fix
 * this class works on the canvas and silently does nothing in production.
 */
export const SCROLLBAR_CLASSES = [
  "[scrollbar-width:none]",
  "[-ms-overflow-style:none]",
  "[&::-webkit-scrollbar]:hidden",
] as const;

export const PORT_FAMILIES: readonly ClassFamily<SnapState>[] = [
  // Main-axis direction.
  {
    owns: oneOf("flex-col", "flex-row"),
    want: (s) => (s.axis === "y" ? "flex-col" : "flex-row"),
  },
  // The scroll port itself, on the main axis.
  {
    owns: oneOf("overflow-y-auto", "overflow-x-auto"),
    want: (s) => (s.axis === "y" ? "overflow-y-auto" : "overflow-x-auto"),
  },
  // Clipped on the cross axis, so a wide panel cannot produce a second scrollbar.
  {
    owns: oneOf("overflow-y-hidden", "overflow-x-hidden"),
    want: (s) => (s.axis === "y" ? "overflow-x-hidden" : "overflow-y-hidden"),
  },
  {
    owns: oneOf("snap-x", "snap-y", "snap-both"),
    want: (s) => (s.axis === "y" ? "snap-y" : "snap-x"),
  },
  /**
   * `snap-y` alone is `scroll-snap-type: y var(--tw-scroll-snap-strictness)`, and
   * that custom property's registered initial value is `proximity`. The strictness
   * class is therefore not optional decoration — it is the other half of a pair,
   * and omitting it silently gives proximity snapping.
   */
  {
    owns: oneOf("snap-mandatory", "snap-proximity"),
    want: (s) => `snap-${s.strictness}`,
  },
  /**
   * Scroll chaining, and the one family keyed on `snapHeight` rather than `axis`.
   *
   * On a **viewport** deck the port *is* the page, so containing the chain is right
   * — it also kills an accidental pull-to-refresh at the top of panel one. On a
   * **fixed** mid-page carousel it is a trap: reaching the last panel would stop the
   * page scrolling dead, with no indication why. Hence `null` there, keeping the
   * browser default.
   */
  {
    owns: oneOf("overscroll-y-contain", "overscroll-x-contain"),
    want: (s) =>
      s.snapHeight === "viewport"
        ? s.axis === "y"
          ? "overscroll-y-contain"
          : "overscroll-x-contain"
        : null,
  },
  /**
   * `h-dvh`, never `h-screen`.
   *
   * `h-screen` is `100vh`, which on iOS Safari is the **large** viewport — the
   * height with the browser chrome retracted. A `100vh` port is therefore taller
   * than the visible area whenever the URL bar is showing, which is on load and
   * after every upward scroll, so every panel is cut off and every snap point sits
   * below the fold. `100dvh` tracks the box that is actually visible.
   *
   * The residual is that `dvh` *changes* as the chrome retracts mid-scroll, moving
   * every snap point under a mandatory scroller. If that shows up in QA the escape
   * hatch is one word — `h-svh` / `min-h-svh`, the small viewport, which never
   * changes at the cost of a strip of the next panel showing.
   */
  {
    owns: (name) => name === "h-dvh" || arbitraryPx("h")(name),
    want: (s) =>
      s.snapHeight === "viewport" ? "h-dvh" : `h-[${clampHeightPx(s.heightPx)}px]`,
  },
];

/**
 * Panel families owned by the **container** — the two things that are a property
 * of the deck rather than of one panel.
 */
export const PANEL_FAMILIES_FROM_PORT: readonly ClassFamily<SnapState>[] = [
  /**
   * `snap-always` (`scroll-snap-stop: always`) forbids skipping past a snap point
   * in one fling. Without it a single fast flick can pass three panels of content
   * with no indication it happened. The cost — N deliberate flicks to traverse — is
   * the right trade for a 3-to-8-panel invitation.
   *
   * `null` rather than `snap-normal` when off: `normal` is the CSS initial value,
   * so emitting the class says nothing and just adds noise to the Style Manager.
   */
  {
    owns: oneOf("snap-always", "snap-normal"),
    want: (s) => (s.stopAlways ? "snap-always" : null),
  },
  /**
   * **`min-h-*` on the panel, `h-*` on the port. Load-bearing, do not merge them.**
   *
   * Two independent reasons:
   * 1. The canvas neutralises the port to `height: auto` so panels stack and stay
   *    editable. A panel on `h-full` resolves `height: 100%` against that `auto`
   *    parent as `auto` and collapses to nothing — there would be no canvas left to
   *    author in.
   * 2. At 400% zoom (WCAG 1.4.10) a viewport-height panel holds about a sixteenth
   *    of its content. `min-h` lets it grow and scroll normally inside the deck;
   *    `h` would clip the rest against the cross-axis `overflow-hidden`.
   */
  {
    owns: (name) => name === "min-h-dvh" || arbitraryPx("min-h")(name),
    want: (s) =>
      s.snapHeight === "viewport"
        ? "min-h-dvh"
        : `min-h-[${clampHeightPx(s.heightPx)}px]`,
  },
];

/** The one family a panel owns itself. Must not overlap the two above. */
export const PANEL_FAMILIES_OWN: readonly ClassFamily<SnapAlign>[] = [
  {
    owns: oneOf("snap-start", "snap-center", "snap-end"),
    want: (align) => `snap-${align}`,
  },
];

/** What a family reconcile wants done, expressed without touching a component. */
export type ClassDiff = { remove: string[]; add: string[] };

const emptyDiff = (): ClassDiff => ({ remove: [], add: [] });

/**
 * The classes to remove and add so `current` satisfies every family, leaving
 * everything else exactly as it was.
 */
export const diffFamilies = <S>(
  current: readonly string[],
  families: readonly ClassFamily<S>[],
  state: S,
): ClassDiff => {
  const diff = emptyDiff();

  for (const family of families) {
    const wanted = family.want(state);
    for (const name of current) {
      if (family.owns(name) && name !== wanted) diff.remove.push(name);
    }
    if (wanted && !current.includes(wanted)) diff.add.push(wanted);
  }

  return diff;
};

/** The all-or-nothing scrollbar family, which `diffFamilies` cannot express. */
export const diffScrollbar = (
  current: readonly string[],
  hideScrollbar: boolean,
): ClassDiff => {
  const diff = emptyDiff();
  for (const name of SCROLLBAR_CLASSES) {
    const present = current.includes(name);
    if (hideScrollbar && !present) diff.add.push(name);
    if (!hideScrollbar && present) diff.remove.push(name);
  }
  return diff;
};

/** The permanent classes not already present. Never removes anything. */
export const missingPermanent = (
  current: readonly string[],
  permanent: readonly string[],
): string[] => permanent.filter((name) => !current.includes(name));

/** Everything the container wants changed on its own class list. */
export const portDiff = (
  current: readonly string[],
  state: SnapState,
): ClassDiff => {
  const families = diffFamilies(current, PORT_FAMILIES, state);
  const scrollbar = diffScrollbar(current, state.hideScrollbar);
  return {
    remove: [...families.remove, ...scrollbar.remove],
    add: [
      ...missingPermanent(current, PORT_PERMANENT_CLASSES),
      ...families.add,
      ...scrollbar.add,
    ],
  };
};

/**
 * What the container wants changed on one of its panels.
 *
 * The permanent panel classes are re-asserted here rather than in `panelDiffOwn`
 * because the port is the one that sees a panel arrive — dropped, pasted, dragged
 * in from another deck, or built from a definition that overrode `attributes`.
 */
export const panelDiffFromPort = (
  current: readonly string[],
  state: SnapState,
): ClassDiff => {
  const families = diffFamilies(current, PANEL_FAMILIES_FROM_PORT, state);
  return {
    remove: families.remove,
    add: [
      ...missingPermanent(current, PANEL_PERMANENT_CLASSES),
      ...families.add,
    ],
  };
};

/** What a panel wants changed on itself. */
export const panelDiffOwn = (
  current: readonly string[],
  align: SnapAlign,
): ClassDiff => {
  const families = diffFamilies(current, PANEL_FAMILIES_OWN, align);
  return {
    remove: families.remove,
    add: [
      ...missingPermanent(current, PANEL_PERMANENT_CLASSES),
      ...families.add,
    ],
  };
};
