# 0046 — A typed time is free, and any container can deal the cards

- **Status:** Accepted
- **Date:** 2026-08-25
- **Extends:** [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md) — the storage
  model, the closed taxonomy and the one-stylesheet rule are unchanged. This is about what a
  designer can *type* and what the panel is willing to *offer*.

## Context

Two complaints, from the designer's chair rather than the code's.

**A slider was being treated as a law.** The numeric box beside each animation slider took a bare
number and clamped it to the slider's own range, so `1.5s` was unreadable and `8s` silently became
`2s` — the duration slider stops at two seconds. A slider's range is a suggestion about where the
useful values live and where dragging should feel proportionate. Enforcing it on the box is what
made the box read as broken.

**Sequencing three elements meant doing arithmetic.** Delay 0, 200, 400 — set by hand, on each
element, and redone every time a duration changed. Meanwhile the runtime had been able to do this
all along: `applyStagger` walks any `[data-anim-stagger]` container's animated descendants in
document order and offsets each one. The *panel* was the restriction, gating the control on
`isCollection` so it appeared on repeats and nowhere else.

So one of these features was mostly an un-gating, and finding that out was most of the work.

## Decision

### 1. Typed times parse `ms` and `s`, and may exceed the slider

`700`, `700ms`, `1.5s`, `.5s`, and the relative `+200` / `-0.1s`, which adjust rather than replace.
Values clamp to `TYPED_MAX` — 30s duration and delay, 60s loop, 5s stagger — rather than to
`PARAM_RANGE`. The slider pegs at its own end when the value has outrun it, which is the honest
reading: *at least this much*, with the exact number in the box beside it.

The ceiling is not nothing. Past 30 seconds a typo is the likelier explanation than an intention,
and a field with no ceiling at all can absorb a stray keystroke into a value nobody can see is
wrong.

⚠️ **Milliseconds stay canonical and the unit never reaches storage.** The attribute format is
unchanged — `d:1500`, not `d:1.5s` — because three consumers downstream assume a bare ms integer
and would each break quietly on a unit-carrying string:

- `runtime.ts` appends the unit itself (`into.d + "ms"`), so `1.5s` would resolve to `1.5sms`;
- `applyStagger` does `parseFloat` on the custom property it just wrote, so `0.7s` would be read
  back as 0.7 **milliseconds**;
- `animation.e2e.spec.ts` pins the published literal `d:150`.

The unit is an input affordance. Parsing normalises once, at the edge, and `parseValueInput` from
the Style panel does the reading — it is pure and imports nothing, so the editor's two
typed-number surfaces agree about what `+200` and `1.5` mean.

**`decodeOpts` had to widen with it.** A decode still clamping to the slider's 2000 would show the
designer a different number every time the document reopened — the same class of bug as a switch
that will not switch, and the reason it is called out here rather than left implicit.

### 2. Stagger is offered on any container that owns a group

Not only repeats. The row appears when the container actually owns two or more animated
descendants — the runtime's own membership rule, which is `closest("[data-anim-stagger]") ===
container`: the nearest stagger container owns a row, so a nested one never compounds with its
parent. That rule now also lives as a pure `animation/stagger.ts`, jsdom-tested against the nested
cases, because the runtime is serialized with `String(fn)` and cannot import — its copy has to stay
inline, and two copies that can disagree need something holding them together.

The row also appears whenever a stagger is already set, whatever the current count. A container
whose children were removed must not hide the control that is still writing an attribute; that is
how a value becomes unreachable.

**The model is Framer's `staggerChildren`, and the alternatives were considered and refused.**
PowerPoint's "after previous" chains each element to the previous one's *end*, which is a queue and
reads as rigid — the thing the request explicitly did not want. Webflow's timeline is a second
authoring surface with its own storage format. Overlapping starts from one interval on the parent
is the dominoes effect at the lowest cost: one control, no per-child configuration, and the ordering
is document order, which is the order the designer already sees in the Layers panel.

Two caps moved, because they were tuned for repeat rows: the tail cap from 600ms to 8s (600ms
across five hand-authored elements compressed every interval a designer picked into something
indistinguishable from none), and the row limit from 15 to 40.

### 3. A staggered group can be previewed on its own

The stagger row gets the play button the slot rows have. The runtime's `only` branch — the editor's
one-element preview — learns about groups: given a container carrying a stagger, it re-resolves
every row it owns and then applies the offsets.

⚠️ **Re-resolving first is load-bearing.** `staggerContainer` *adds* to whatever `--ain-dl` already
holds, so a preview that skipped it would compound 400ms into 800 into 1200 across successive
presses. `applyStagger`'s per-container body is extracted into `staggerContainer` so the page path
and the preview share one implementation.

## Consequences

- **The settle cap is now derived.** It was a flat 4.5s justified as comfortably exceeding "the
  longest animation the panel can produce (2s duration plus 2s delay)" — which decision 1 made
  false. A fixed cap would drop an element out of its own animation halfway through a 30s preview.
- **A stagger of zero clears its attribute.** `String(0)` is `"0"`, which is truthy, so dragging the
  slider back to its minimum used to leave an inert `data-anim-stagger="0"` that `hasAnimation`
  counted as a configured animation. Zero is the absence of a stagger, not a stagger of nothing.
- **`data-anim-state` is not assertable in the editor canvas**, and this is where that got
  discovered. A `MutationObserver` on it inside the canvas fires for the write and reports the
  attribute already gone — for the *existing* single-element play button exactly as much as for the
  new group one, so whatever strips it predates this work. Editor tests assert `--ain-dl`; the
  published-page test asserts computed `animation-delay`, where the whole chain is live. Recorded in
  `RISKS.md {#anim-state-unassertable-in-canvas}`.
- **Long staggers are silently compressed.** Forty rows at 250ms would want ten seconds and get
  eight. The cap is deliberate and the compression is invisible — `RISKS.md {#stagger-tail-cap}`.
- **The taxonomy is untouched.** No new preset, no new keyframe, no change to
  `collectAnimationAssets`, which scans preset ids and never opts values. ADR 0015 stands.
