import {
  COLLAPSED_ATTR,
  DRAGGING_ATTR,
  EMPTY_ATTR,
  EMPTY_OK_ATTR,
  EMPTY_TEXT_ATTR,
} from "./rules";

/**
 * The canvas half of the empty state.
 *
 * ## Where this is mounted, and why it matters
 *
 * It is appended to `canvasCss` in `constants/default-options.ts`, next to the
 * animation stylesheet, for the reason documented there: `FrameView.renderBody`
 * writes `canvasCss` into the frame on **every** render, so it survives a page
 * switch or an undo remount, whereas a `<style>` appended on `canvas:frame:load`
 * has to win a race with that same render.
 *
 * `canvasCss` is also absent from `HEADLESS_RENDER_OPTIONS`, which is what
 * guarantees none of this can reach a published page.
 *
 * ## Five rules that keep the canvas honest
 *
 * 1. **`outline`, never `border`.** A border changes the box size, so the canvas
 *    would stop matching the published page by two pixels everywhere.
 * 2. **The label is absolutely positioned**, so it contributes no layout at all —
 *    but that means the host needs to be a containing block, and `position:
 *    relative` is the only way to give it one. That declaration is **not** safe by
 *    construction, which is what rule 5 exists to handle. An earlier version of
 *    this docblock argued it was ("the host is empty, so it has no descendants
 *    whose containing block could move") and that reasoning was wrong: `position`
 *    also decides how the element is placed by *its own parent*. Forcing
 *    `relative` onto a `position: absolute` scrim drops it into normal flow.
 * 3. **The host's `display` is never touched.** Overriding it would change how the
 *    element participates in *its own* parent — a grid item turning into a block,
 *    an inline element becoming block-level.
 * 4. **The hairline is on {@link EMPTY_ATTR}; only the reserved height is on
 *    {@link COLLAPSED_ATTR}.** Height and visibility are different questions, and
 *    conflating them was wrong: an empty grid cell stretches to the height of its
 *    filled sibling, so it measures tall while still showing nothing at all. It
 *    needs the hairline and does *not* need `min-height`. Splitting the two gives
 *    each element exactly what it lacks — and since `outline` takes no space, the
 *    hairline costs no layout fidelity against the published page.
 * 5. **An affordance never outranks the designer.** See below — this is the one
 *    that the cover block's scrim was broken by, and it is load-bearing for every
 *    sheet on `canvasCss`. ADR 0022.
 *
 * ## Why half of this sheet is inside `@layer utilities`
 *
 * GrapesJS concatenates `canvasCss` into a single **unlayered** `<style>` in the
 * frame body, while Tailwind's browser build emits every utility inside
 * `@layer utilities`. Unlayered declarations beat layered ones *regardless of
 * specificity*, so `[data-srg-empty] { position: relative }` silently outranked
 * `.absolute` — and no selector tuning inside an unlayered sheet can lose that
 * fight, because losing the cascade is not a specificity question.
 *
 * So every declaration that can collide with a designer's own moves into
 * `utilities`, wrapped in `:where()` to strip it to zero specificity. A real
 * utility (`.absolute`, at `(0,1,0)`) then wins on specificity, unlayered Style
 * Manager CSS wins over both, and where nothing competes the rule still applies —
 * which is the whole affordance, unchanged, for every element that has not been
 * positioned or sized by hand.
 *
 * Reusing Tailwind's own layer name is deliberate and load-bearing. A layer's
 * position is fixed when it is **first declared**, and this sheet races Tailwind's:
 * a bespoke `@layer srg-affordance, theme, …` would be *appended last* — the
 * highest priority of all — whenever Tailwind's sheet happened to register first,
 * reintroducing exactly this bug. Restating Tailwind's four names in Tailwind's
 * own order makes the outcome identical whichever sheet the browser sees first.
 *
 * It also self-heals against Tailwind's asynchronous compile: before `.absolute`
 * has been generated there is nothing to lose to, so the element collapses for a
 * frame and snaps back when the utility lands. A `getComputedStyle` gate in the
 * plugin would instead read `static` during that window and stamp a permanently
 * wrong answer.
 *
 * GrapesJS's own dashed-outline mode (`.gjs-dashed *[data-gjs-highlightable]`,
 * behind the Outline button in `TopBar/action-bar.tsx`) is left alone — it answers
 * "show me every box", which is a different question from "this one is empty".
 */

/** Neutral enough to read on both a white and a photographic canvas. */
const LINE = "rgba(120, 124, 148, 0.45)";
const TEXT = "rgba(90, 94, 115, 0.75)";
const ACCENT = "#3b97e3"; // GrapesJS's own selection blue.

/** A 24px dashed-square glyph, so the drop hint reads before the words do. */
const DROP_ICON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' fill='none' stroke='%23787c94' stroke-width='1.5' stroke-linecap='round' stroke-dasharray='3 3'%3E%3Crect x='2.75' y='2.75' width='14.5' height='14.5' rx='2'/%3E%3C/svg%3E\")";

/**
 * A media placeholder is the element's own background, because an `<img>` is a
 * replaced element and cannot carry a pseudo-element. `EMPTY_OK_ATTR` opts out:
 * the Lottie poster is deliberately a bare `<img>` with no `src` at all, so that
 * a block with no poster renders nothing rather than a broken-image glyph.
 */
const SRCLESS_IMG = `img:not([src]):not([${EMPTY_OK_ATTR}]), img[src=""]:not([${EMPTY_OK_ATTR}])`;

export const EMPTY_STATE_CSS = `
/*
 * Tailwind's own layer order, restated. Not a new layer name — see the docblock.
 */
@layer theme, base, components, utilities;

/*
 * Everything that can collide with a designer's own declaration, at zero
 * specificity in the lowest layer that competes. The designer always wins.
 */
@layer utilities {
  :where([${EMPTY_ATTR}]) {
    /* Only so the label below has a containing block. Rule 2. */
    position: relative;
    border-radius: 2px;
  }

  :where([${COLLAPSED_ATTR}]) {
    min-height: 56px;
  }

  :where(${SRCLESS_IMG}) {
    min-width: 64px;
    min-height: 64px;
    background: ${DROP_ICON} center / 24px no-repeat, rgba(120, 124, 148, 0.06);
  }
}

/*
 * Paint-only, and editor-owned on purpose. This stays unlayered — the same
 * territory as GrapesJS's own \`.gjs-selected { outline: … !important }\` — so an
 * \`outline-none\` utility cannot hide the affordance entirely. It costs no layout,
 * so it cannot cost fidelity against the published page either.
 */
[${EMPTY_ATTR}] {
  outline: 1px dashed ${LINE};
  outline-offset: -1px;
}

${SRCLESS_IMG} {
  outline: 1px dashed ${LINE};
  outline-offset: -1px;
}

/*
 * The label and the glyph. Unlayered, because a pseudo-element of ours is not
 * something a designer's stylesheet can reach, so there is nothing to lose to.
 */
[${EMPTY_ATTR}]::after {
  content: attr(${EMPTY_ATTR});
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 4px 8px;
  opacity: 0;
  transition: opacity 120ms ease;
  pointer-events: none;
  font: 500 12px/1.2 ui-sans-serif, system-ui, sans-serif;
  letter-spacing: 0.01em;
  color: ${TEXT};
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

[${EMPTY_ATTR}]::before {
  content: "";
  position: absolute;
  inset: 0;
  margin: auto;
  width: 20px;
  height: 20px;
  transform: translateY(-14px);
  background: ${DROP_ICON} center / contain no-repeat;
  opacity: 0;
  transition: opacity 120ms ease;
  pointer-events: none;
}

/* The label rides up to make room for the glyph, but only where there is room. */
[${COLLAPSED_ATTR}]::after {
  transform: translateY(11px);
}

[${EMPTY_ATTR}]:hover::after,
[${EMPTY_ATTR}].gjs-selected::after,
[${EMPTY_ATTR}]:hover::before,
[${EMPTY_ATTR}].gjs-selected::before {
  opacity: 1;
}

/* A drag is in flight: every drop target announces itself at once. */
body[${DRAGGING_ATTR}] [${EMPTY_ATTR}] {
  outline: 1px dashed ${ACCENT};
  outline-offset: -1px;
  background-color: rgba(59, 151, 227, 0.06);
}

body[${DRAGGING_ATTR}] [${EMPTY_ATTR}]::after,
body[${DRAGGING_ATTR}] [${EMPTY_ATTR}]::before {
  opacity: 1;
}

body[${DRAGGING_ATTR}] [${EMPTY_ATTR}]::after {
  color: ${ACCENT};
}

/*
 * Text: Notion's treatment, not a box. The hint flows inline rather than being
 * absolutely positioned, so it inherits the element's own font, colour and
 * text-align and sits exactly where the real text will — and, as the element's
 * only content, it gives the element height for free.
 */
[${EMPTY_TEXT_ATTR}]::after {
  content: attr(${EMPTY_TEXT_ATTR});
  opacity: 0.38;
  pointer-events: none;
}
`;
