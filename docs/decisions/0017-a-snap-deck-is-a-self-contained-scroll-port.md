# 0017 — A snap deck is a self-contained scroll port, made of classes only

- **Status:** Accepted
- **Date:** 2026-08-16
- **Supersedes:** nothing. Sits beside [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md),
  which owns *motion*; this owns *how the page is traversed*.

## Context

The full-screen snap deck — each section filling the viewport, one flick per section — is the
dominant format for a digital invitation in this market, and the editor could not express it. The
layout vocabulary was `Columns` and `Repeat`, both flow-layout primitives. Nothing in
`packages/editor` or the public render path mentioned `scroll-snap`, `scrollIntoView`, or a scroll
listener.

Three constraints decided the shape:

1. **The published markup is not the document.** `renderPublicProject` injects the rendered HTML
   into a `<div data-env>` **inside** a Next page, under a root layout shared by every public and
   legal page and by the watermark. Anything a snap feature needs from `html` or `body` is
   therefore not its own to take.
2. **The artefact is a wedding invitation opened on a phone, on mobile data.** That is the same
   constraint that made `tailwind-runtime.ts` compile server-side rather than ship a browser JIT,
   and that made the animation runtime ~10 KB with a failsafe. Every byte of script is charged to
   a guest on a bad connection.
3. **Mandatory snap is hostile to some readers.** A magnified viewport under `scroll-snap-type:
   mandatory` can land between snap points and be dragged back off the content it was reading —
   which is most likely to affect exactly the people who set `prefers-reduced-motion`.

## Decision

**One block: a self-contained scroll port (`srg-comp-snap-1`) holding N panels
(`srg-comp-snap-panel-1`), styled entirely with Tailwind utility classes and shipping no runtime
JavaScript at all.**

- The port owns its own scroll box (`overflow-y-auto` + `scroll-snap-type`) and its own height. A
  `snapHeight` trait switches between `h-dvh` — which, dropped as the only top-level block, makes
  the whole invitation a full-screen deck — and `h-[Npx]`, which makes the same type an in-page
  carousel. An `axis` trait covers vertical and horizontal.
- Every derived class belongs to a **family** that knows what it owns and what it wants, so a
  recompute never touches a class the designer added.
- `motion-reduce:snap-none` is permanent and is deliberately **not** exposed as a trait. Under
  reduced motion the deck degrades to an ordinary scroller with every panel present, in order.
- The editor canvas **dismantles** the port by default (unlayered `canvasCss`, so it beats
  `@layer utilities` without specificity games) and a top-bar **Live snap** toggle puts it back.

## Alternatives rejected

**A page-level snap mode.** Making every top-level section a panel would need
`html, body { height: 100%; overflow: hidden }` on the published page. Per constraint 1 those rules
cannot be scoped to one invitation — they would leak into the layout every legal page shares. It
also fights the mobile address bar in a way a bounded port does not, and has no in-editor analogue
to author against.

**A JS runtime, like animation's.** It would buy configurable easing, wheel-driven horizontal
scrolling, and a snap-point indicator. Rejected on constraint 2: `scroll-snap-type` and
`scroll-snap-align` are CSS the browser already implements natively, with momentum and
accessibility handled. Paying a serialized runtime, an observer and a failsafe to reimplement them
worse is the wrong trade for this artefact. The accepted cost is stated rather than hidden: **a
horizontal deck cannot be driven by a vertical mouse wheel**, which is acceptable when
`deviceManager.default` is `mobile-small` and the artefact is opened by swiping.

**A second component tree for the canvas** — one authorable, one faithful. Rejected in favour of
one tree plus neutralising CSS, so that what a designer edits is literally what publishes, and
there is no second representation to drift.

**`h-screen` for the viewport case.** `100vh` on iOS Safari is the *large* viewport, so panels are
cut off by the URL bar on load and every snap point sits below the fold. `h-dvh` tracks the visible
box. The residual — `dvh` changing as chrome retracts mid-scroll, which moves snap points — is
known and unfixed; the escape hatch is `svh`.

## Consequences

- **Publishing a deck adds zero JavaScript** and it works with scripts disabled.
- **The block only works because arbitrary variants now reach published pages.** `hideScrollbar`
  needs `[&::-webkit-scrollbar]:hidden`, and building this surfaced that `getHtml()` escapes the
  `&` — so every arbitrary variant compiled on the canvas and shipped *nothing*. Fixed in
  `packages/editor/src/render/class-candidates.ts`. → [`../RISKS.md`](../RISKS.md#tailwind-compile)
- **A `view`-triggered animation inside a `fixed` carousel may never play**, and "not played" means
  invisible. The animation runtime needed no change — its observer handles nested clipping
  correctly — but `load` is the right trigger inside a carousel.
  → [`../RISKS.md`](../RISKS.md#anim-in-nested-scroller)
- Both types are in `RUNTIME_BLOCK_TYPES`, so a generator may emit
  `{ "type": "srg-comp-snap-1", "panels": 5 }` and get five real panels.
- Neither type takes `lockDefinitions` or `SRG_GROUP_PROP`: reordering and deleting panels is the
  primary edit on a deck, and `groupChildren` would hide every panel from Layers, which is the
  tree you navigate a deck by.
