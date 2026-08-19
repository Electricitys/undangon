# 0022 — An editor affordance loses the cascade on purpose

- **Status:** Accepted
- **Date:** 2026-08-18
- **Supersedes:** nothing. Constrains every sheet mounted on `canvasCss`, and so sits beside
  [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md) (animation is attributes plus
  one stylesheet) and [ADR 0017](./0017-a-snap-deck-is-a-self-contained-scroll-port.md), both of
  which put CSS on that seam.

## Context

The empty-block affordance draws a dashed hairline and a "Drop into …" label on any container a
designer has not filled in yet. The label is an absolutely positioned pseudo-element, so the host
has to be a containing block, so the sheet declared `[data-srg-empty] { position: relative }`.

That broke the cover block. Its "Background overlay" is a childless `div` with
`absolute inset-0 bg-black/70` — a scrim that darkens the cover art. Being childless, it got the
affordance; being given `position: relative`, it left its containing block, `inset-0` re-resolved
against itself, and a 70%-black box dropped into normal flow below the artwork.

The sheet's own docblock had argued the declaration was safe *by construction*: "the host is empty
by definition and so has no descendants whose containing block could move." That reasoning is
wrong, and wrong in a way worth recording — it accounts only for descendants. `position` also
decides how the element is placed **by its own parent**.

The mechanism underneath is not specificity. GrapesJS concatenates `canvasCss` into a single
**unlayered** `<style>` in the canvas iframe body, while Tailwind's browser build emits every
utility inside `@layer utilities`. **An unlayered declaration beats a layered one regardless of
specificity**, so `[data-srg-empty]` outranked `.absolute`, and no selector tuning inside an
unlayered sheet could have lost that fight. The same origin quietly overrode `rounded-*` with the
hairline's `border-radius: 2px` and `min-h-*` with the collapsed helper's `min-height: 56px`.

Two mechanisms were considered and rejected:

- **An overlay layer**, which is what Figma, Framer and Wix do: editor chrome is composited above
  the document from measured rects and the user's element is never touched. It is the right answer
  in the abstract, and GrapesJS even has the layer (`.gjs-cv-tools`, where badges and toolbars
  live) — but it means per-node rect tracking and scroll synchronisation for every empty box on a
  long invitation.
- **Deciding in JavaScript** — read `getComputedStyle(el).position` in the plugin's existing
  measure pass and stamp the override only on a `static` host. It loses to its own timing.
  Tailwind's compile is asynchronous and promise-chained; the flush is one `queueMicrotask` and
  always wins that race, so it reads `static` for an element whose `.absolute` has not been
  generated yet and stamps a permanently wrong answer. Every decision so moved also leaves
  `rules.ts` — the pure, node-testable half of the plugin — for the DOM half the suite cannot reach.

## Decision

**An editor affordance never emits a declaration that can outrank the designer's own.** Concretely,
for any sheet mounted on `canvasCss`:

1. **A declaration that can collide goes inside `@layer utilities`, wrapped in `:where()`.** The
   layer puts it below unlayered Style Manager CSS; `:where()` drops it to zero specificity so a
   real utility at `(0,1,0)` beats it. Where nothing competes it still applies, which is the
   affordance working exactly as before for every element nobody has positioned or sized by hand.
2. **Restate Tailwind's layer order; never invent a layer name.** A layer's position is fixed when
   it is *first declared*, and these two sheets race. A bespoke `@layer srg-affordance, theme, …`
   is *appended last* — the highest priority of all — whenever Tailwind's sheet registers first,
   which would reintroduce this bug intermittently. Emitting Tailwind's own four names in
   Tailwind's own order makes the result identical whichever sheet the browser sees first.
3. **Paint-only rules stay unlayered.** `outline` costs no layout, so it cannot cost fidelity
   against the published page, and an `outline-none` utility must not be able to switch the
   affordance off entirely. This is the same territory GrapesJS claims with
   `.gjs-selected { outline: … !important }`. Pseudo-elements stay unlayered too — nothing a
   designer writes can reach them.
4. **Where layering cannot reach, the selector carries the opt-out.** A rule that competes with
   nothing wins by default: `img:not([src]) { min-width: 64px }` still beat the Lottie poster,
   whose own sheet sets `width`/`height` and not `min-width`. Those selectors take
   `:not([data-srg-empty-ok])`.
5. **Prefer keeping an element out of the affordance to styling around it.** `droppable: false` on
   a decorative node answers the question at the model layer, is visible in the Layers panel, and —
   unlike `data-srg-empty-ok` — is a component prop, so it never serialises into published HTML.

## Consequences

- The cover scrim keeps `position: absolute`, and the fix is **self-healing** under the Tailwind
  race: before `.absolute` exists there is nothing to lose to, so the element collapses for a frame
  and snaps back when the utility lands.
- **A designer can now switch parts of the affordance off**, by setting `min-h-0` or a `rounded-*`
  or a `position` of their own. That is the intended trade: an element whose box the designer has
  taken control of is not one the editor should be inflating. `droppable: false` and
  `data-srg-empty-ok` remain for the "empty on purpose" case.
- Guarded by string assertions on `EMPTY_STATE_CSS` in `empty-state.test.ts` — the cascade is not
  observable in node, but what regressed was the text of the stylesheet, and each guarded
  declaration is one a designer must be able to beat.
- **Two known gaps are unchanged by this ADR** and recorded in
  [`RISKS.md`](../RISKS.md): `min-height: 56px` can still be stamped from a measurement taken
  before Tailwind has compiled (`min-height` beats `height` in used-value maths, so layering cannot
  undo it), and the affordance still bakes into canvas-derived thumbnails.
