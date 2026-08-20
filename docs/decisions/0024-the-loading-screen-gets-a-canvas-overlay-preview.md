# 0024 — The loading screen gets a canvas overlay preview

- **Status:** Accepted
- **Date:** 2026-08-19
- **Supersedes:** the last consequence of
  [ADR 0018](./0018-the-loading-screen-is-markup-and-the-reveal-is-css.md) — *"The canvas unpins the
  overlay so it can be designed. There is no live-preview toggle of the sort ScrollSnap has."* The
  rest of 0018 — markup hides, CSS reveals — is untouched and this change does not go near it.
  Constrained by, and takes a stated exception to,
  [ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md).

## Context

ADR 0018 argued against a preview toggle for the loading screen, and the argument was:

> the overlay's "dismissed" state is invisible by definition, so a live-preview toggle of the sort
> ScrollSnap has would only ever show a blank canvas.

That is true, and it answers a question nobody was asking. It reads "preview" as *play the
dismissal* — the way `anim:preview` plays an entrance — and a dismissed splash is indeed nothing to
look at.

The question designers actually had is the other one: **show it to me pinned.** A splash is designed
against the page it covers. A translucent scrim, a colour that has to hold up over the section
underneath, the contrast of the wordmark against a photograph — none of those can be judged while
the overlay sits in normal flow at the bottom of the document, which is exactly where
`LOADER_CANVAS_CSS` had put it, permanently, with no way out.

The cover block had already met this problem and solved it, in
`apps/web/components/pages/editor/plugins/cover-block.tsx`: a `forceOpen` checkbox that decides,
per block, whether the overlay covers the canvas. The loading screen was the one full-screen overlay
without the switch, and "make it work like the cover" is what was asked for.

## Decision

**A loading screen carries a `previewOverlay` trait, and the canvas reads it from the DOM.**

1. **The trait is a model prop, the stamp is not.** `previewOverlay` is an ordinary `changeProp`
   checkbox — it defaults to `false`, so every existing document opens unchanged and `avoidDefaults`
   stores nothing until somebody switches it on. What reaches the canvas is
   `data-srg-loader-preview`, written straight onto `component.getEl()` by
   `LoadingScreen/preview-plugin.ts` and never through `addAttributes`. That is Pattern C from
   `EmptyState/grapesjs-plugin.ts`: a model write would land in the saved project JSON, in the
   published HTML, in the SelectorManager and in the undo stack — one history entry per click of a
   checkbox that means nothing outside the editor.

2. **It is not a component `script`, which is how the cover does it.** The cover can afford one; the
   loading screen cannot. GrapesJS emits component scripts as a single `<script>` *after* all the
   markup, and routing around that channel is the entire reason the loader's runtime rides the
   pre-markup seam in `render-public-project.tsx` (ADR 0018). Giving it a script for an editor-only
   toggle would put a script on every published page carrying a splash, for a feature no guest can
   reach.

3. **The canvas sheet stays unlayered, `!important` and all — an explicit exception to ADR 0022.**
   Rule 1 of that ADR says a declaration that can collide goes inside `@layer utilities` wrapped in
   `:where()`, so a designer's own utility wins. It is about *affordances*: a hairline, a drop hint,
   a label drawn over somebody's work.

   This sheet is not an affordance. It is a **mirror of a published stylesheet**, and that sheet
   (`loader/loader-css.ts`) pins the overlay unlayered. A zero-specificity mirror would lose to a
   stray `relative` and show the designer something the published page will not do — which is the
   one failure a preview cannot have. The corner labels are pseudo-elements, which rule 3 leaves
   unlayered anyway.

4. **Both states are labelled.** Unpinned, a loading screen is indistinguishable from a cover or a
   hero and behaves completely differently at publish time. Pinned, it looks like the editor has
   hung. Each state's corner tag says which one you are looking at, and the pinned tag says how to
   get out of it.

Alongside it, the three overlays now agree on a stacking order in one place —
`packages/editor/src/overlay/layers.ts`: splash (60) over cover (50) over gallery lightbox (40). The
lightbox and the cover had both been `z-50`, so which of them painted on top was decided by where a
designer happened to drop a block.

## Consequences

- **The preview is per block, not per document**, matching the cover. Two loading screens on one page
  (which nothing prevents) can be previewed independently, and the topmost one wins — the same answer
  a published page would give.
- **A pinned preview hides the page underneath**, exactly as it will for a guest. That is the point,
  and it is also why the label carries the way out: the trait panel is still reachable, because the
  overlay stays selected.
- **Entrance animations behave differently under a pinned preview.** `animation/runtime.ts` gates
  every entrance behind `.srg-dialog[data-open="true"]`, and the loader carries both. So `anim:preview`
  with the splash pinned reproduces what a guest sees *before* it lifts — nothing playing — which is
  correct and not obvious. Unpin it to preview the page behind.
- **`loader-css.ts` stopped declaring `display`/`align-items`/`justify-content`.** They duplicated the
  overlay's own Tailwind classes, and because that sheet is concatenated after the project's CSS into
  one unlayered `<style>`, they silently overruled any Style Manager rule a designer wrote on the
  splash. Removing them changes nothing about an untouched splash and hands the cascade back.
- ADR 0018's consequence list now has one bullet that is no longer true. It is left as written —
  an ADR records what was decided when, and this file is where the change lives.
