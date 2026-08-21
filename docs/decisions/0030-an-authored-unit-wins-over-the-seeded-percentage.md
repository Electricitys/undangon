# 0030 — An authored unit wins over the seeded percentage

- **Status:** Accepted
- **Date:** 2026-08-21
- **Supersedes:** one clause of
  [ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md) §3 — *"The drag writes
  offsets, in percentages, and nothing else"*. Everything else in 0027 stands: the gesture is still
  granted per drag, `dmode` is still never written, and the *seed* is still a percentage.

## Context

ADR 0027 chose percentages with a real argument behind it: the *Free position* action gives a
parent an `aspect-ratio`, so the frame is proportional and a percentage means the same thing at
every width. That is still the right default.

What it did not anticipate is a designer setting `left: 40px` deliberately and then dragging. The
drag converted it straight back to a percentage of the frame, so the unit could be chosen but not
kept — and there was no way to work in pixels at all.

## Decision

**A drag preserves the unit already on the axis it is writing. The seed is unchanged.**

### 1. Per axis, from the specified declaration

`dragUnitFor` reads every `#id` declaration that applies — `getDeviceMedias()` plus
`Css.getIdRule`, the reader `competingAnchor` already used — and takes the last one, which is the
mobile-first cascade. `left` and `top` are answered separately, so an element pinned in pixels
horizontally and proportionally vertically keeps both.

It must be the **specified** value, not the computed one. Computed style resolves `%` and `px` to
the same used pixels, so it cannot tell them apart — the same reason `hasCompetingAnchor` cannot use
it to tell a right-anchored box from a left-anchored one.

### 2. Only `px` and `%`

Everything else falls back to `%`. This is a real limit, not an oversight:

- `px` is what the drag natively produces, and needs no basis.
- `%` divides by the frame's measured box, which the drag already reads.
- `rem`, `em`, `vh`, `vw` would each need a basis this code does not have, and `calc()` has no unit
  at all. Converting them would silently discard the authoring intent — an element deliberately
  positioned in `rem` would come back in pixels after one drag.

So an axis authored in any other unit keeps `%`, and a designer who wants `rem` types it. The field
holds it; the drag does not.

### 3. The seed stays a percentage

A fresh *Free position* still writes `%`, and `dropStyleFor`'s unit arguments default to `%`. ADR
0027's reasoning is untouched: the responsive-by-default choice remains the default, and pixels are
opt-in per element, per side.

## Consequences

- **A class-positioned element has no unit to read.** `left-4` is a Tailwind class, not a
  declaration, so the first drag necessarily invents one and it is `%`.
  `hasCompetingAnchor` can already tell *that* a class anchors an axis but not *what* to; valuing a
  class is a different problem and is not solved here.
- **The unit is resolved once per gesture, not per move** — the answer cannot change mid-drag, and
  the drag is about to overwrite the declaration it is reading.
- **`parsePx` became `parseLength`.** It was exported, tested, and had no callers; growing it was
  cheaper than adding a third length parser beside it and `parseRotate`.
- **A px↔% round-trip now makes an old inaccuracy visible.** The frame basis is
  `getBoundingClientRect()` — the border box — while CSS percentage offsets resolve against the
  containing block's *padding box*. On a frame with a border the two disagree, and converting
  between units is what surfaces it. Recorded in `RISKS.md` rather than changed, because changing
  the basis would move every design already authored against it.
- **The anchored *side* is still not preserved.** An element anchored by `right` still gets
  `right: auto` and a new `left`. Respecting the side as well as the unit is the natural follow-up
  and a larger change: it turns `hasCompetingAnchor` from a boolean into a value reader and needs a
  right/bottom basis the drag never computes.
