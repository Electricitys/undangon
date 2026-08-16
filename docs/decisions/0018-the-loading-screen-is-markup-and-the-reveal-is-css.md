# 0018 — The loading screen is markup, and the reveal is CSS

- **Status:** Accepted
- **Date:** 2026-08-16
- **Extends:** [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md), whose safety
  property this preserves by inverting its mechanism.

## Context

A digital invitation opens onto a designed page whose fonts arrive from a third-party CDN with
`font-display: swap` and **no preload** — they are `@font-face` text inside the page's single
inline `<style>`, put there by the `getCss` patch in `font-picker/grapesjs-plugin.ts`. Images are
plain `<img>` with no priority hints. So the first seconds of a published invitation are a reflow:
fallback type, then the designer's type, then the photographs. A splash that covers that is the
conventional answer, and the product had nothing.

ADR 0015 settled the rule that makes motion safe here: **nothing may be hidden by CSS**, because a
published page is injected with `dangerouslySetInnerHTML` and an element hidden by something that
can fail is a *blank wedding invitation*, discovered by the customer after they publish.

A loading screen cannot obey that rule literally. Hiding the page is the feature.

## Decision

**The overlay is ordinary markup that covers the page by existing, and the reveal is a CSS
animation that needs no JavaScript. The runtime only ever makes the reveal happen sooner.**

| | animation (0015) | loading screen |
|---|---|---|
| what hides | CSS, reversibly (paused at frame 0) | markup — an opaque `fixed inset-0` overlay |
| what reveals | the runtime | **CSS, on a timer** |
| no JavaScript | nothing was ever hidden | revealed after the failsafe delay |

Both degrade to *content visible*. That is the property 0015 exists to protect, and it is
preserved here by moving the script to the other side of the mechanism rather than by exempting
the feature.

Consequences of that choice, all load-bearing:

- **The failsafe is a CSS animation, not a `setTimeout`.** A timer is JavaScript, and JavaScript is
  what is being insured against.
- **A live runtime disarms it** (`data-srg-loader-armed` → `animation: none`) as its first act, so
  the two never compete on a working page. The failsafe fires only when nothing was there to
  disarm it.
- **The failsafe delay is derived, not written down** — `LOADER_BOUNDS.timeout[1] + 3000`. It has
  to sit strictly above every configurable JS timeout, or the CSS would reveal the page *while the
  runtime still thought it was loading*. The first draft wrote both numbers by hand and set them
  equal.
- **Ready means `window` load *and* `document.fonts.ready`**, clamped by a `min` (no flicker on a
  warm cache) and a `timeout` (a stalled CDN font costs seconds, not the invitation).

## The overlay is a `.srg-dialog`, and that is the whole integration

The animation runtime already gates every `load` trigger behind `.srg-dialog[data-open="true"]`
and watches `data-open` subtree-wide with a `MutationObserver` — built for the cover block. A
loading screen is the same *kind* of thing: a full-screen overlay that hides the page until
something dismisses it.

So the overlay carries that class and that attribute, and writes `data-open="false"` when it
lifts. Entrances do not burn unseen behind the splash, and they are released as it fades — with
**no change to the 695-line serialized animation runtime**. The plan for this work budgeted for
widening that gate; reading it showed the gate was already the right shape.

This is a contract, not a coincidence. Renaming `.srg-dialog` breaks the cover block, this block
and the animation gate together.

## Alternatives rejected

**A component `script`.** GrapesJS emits those as one `<script>` *after* all markup
(`jsInHtml` defaults true), so an overlay placed anywhere but first would paint every section
above it before existing — a guaranteed flash of the content it exists to hide. It rides the
pre-markup channel in `render-public-project.tsx` instead, beside animation.

**Hiding the page and revealing it with the runtime** — the shape the original design sketch
proposed, including stamping the wrapper `<div>` in `render-public-project.tsx`. Rejected outright:
it is exactly the failure mode 0015 forbids, and it fails on a wedding day.

**A configurable CSS failsafe.** It is not a design choice; it is the answer to "what if no
JavaScript ever runs". Exposing it as a trait would let a designer set it below the JS timeout and
invert the ordering above.

## Consequences

- A page with no loading screen publishes **byte-identical** to how it published before this
  existed — `collectLoaderAssets` returns `null`, same economy as `collectAnimationAssets`.
- **A JS-disabled guest looks at the splash for 15 seconds.** Stated rather than hidden; the
  alternative is a mechanism that can leave the page blank forever, and a JS-disabled guest is
  rare where a failed script is not.
- On a page with a loading screen but **no cover block**, a `cover`-triggered animation now waits
  for the splash rather than firing immediately. It still fires; the ordering is arguably more
  correct, but it is not obvious from the trait's name.
  → [`../RISKS.md`](../RISKS.md#loader-holds-the-cover-gate)
- The canvas **unpins** the overlay so it can be designed. There is no live-preview toggle of the
  sort ScrollSnap has, because the dismissed state is invisible by definition — a toggle would only
  ever show a blank canvas.
