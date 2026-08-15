# 0015 — Animation is component attributes plus one hand-authored stylesheet

- **Status:** Accepted
- **Date:** 2026-08-15
- **Source:** deep dive [`../features/animation.md`](../features/animation.md)

## Context

Nothing in the product moved. The Style Manager's "Extra" sector exposed raw `transition` and
`transform` text fields and there was no way to author `@keyframes` at all, so a designer could
not give an invitation an entrance, an ambient float, or anything else the category takes for
granted.

Four constraints decided the shape, and each of them ruled out the obvious approach:

1. **`data` is closed at the top level.** `TemplateDataSchema`, `BlockFragmentSchema` and
   `PROJECT_KEYS` all set `additionalProperties: false`, and the zod save schemas strip unknown
   keys *silently*, returning 200. A new `animations` key would vanish on save with no error.
2. **Tailwind `animate-*` does nothing on a published page.** `tailwind-runtime.ts` compiles from
   classes scraped out of the rendered markup against a utilities-only entry; `tw-animate-css` is
   not in it. Anything relying on those classes renders on the canvas and publishes inert.
3. **Repeat rows are symbol clones sharing one `attributes` object** (`render/repeat-row-ids.ts`).
   Per-row configuration is impossible, so any stagger has to be derived at runtime.
4. **A published page is injected with `dangerouslySetInnerHTML`.** An entrance is an element held
   invisible until something reveals it. If that "something" can fail, the failure mode is not a
   plainer page — it is a **blank wedding invitation**, discovered by the customer after they
   publish.

A React panel was chosen over GrapesJS traits for a separate reason: the trait manager is a
hand-rolled switch (`TraitManager/trait-property-field.tsx`) with no number, slider, grouping or
conditional-visibility support, and traits would have to be patched onto every registered
component type — missing any the marketplace adds later.

## Decision

Animation is **`data-anim-*` attributes on the component**, interpreted by **one hand-authored
stylesheet** and **one generic runtime script**, both derived from the rendered markup at publish
time by `collectAnimationAssets` and injected in `render-public-project.tsx` beside
`compileTailwindFor`.

- **Nothing is hidden by static CSS.** An element waiting to enter is *paused at frame 0 of its own
  entrance* — `[data-anim-in][data-anim-state="pending"] { animation-play-state: paused }`. Only
  the runtime writes `data-anim-state`, so no JavaScript means no hidden elements. Because animated
  values outrank normal declarations, a designer's `#id { opacity: 1 }` cannot defeat it either,
  which a plain `opacity: 0` rule would lose to.
- **The runtime knows nothing about presets.** It writes generic custom properties — a duration, a
  delay, a signed offset, an intensity — and the stylesheet derives every preset-specific value
  from them. Its easing curves and slot defaults are serialized into the call from the vocabulary,
  so there is no second copy of them to drift.
- **The preset taxonomy is closed**: ten entrances, seven loops, four exits, four named easings,
  three triggers. A page ships only the presets it uses.
- **One trigger per element**, not per animation, so entrance / loop / exit read as one lifecycle.
- **The canvas never animates on its own.** The stylesheet rides on the `canvasCss` editor config;
  the two commands (`anim:replay`, `anim:preview`) are the only things that ever write a state.

## Consequences

- **All motion requires JavaScript, by design.** The gate is what makes that safe: a blocked or
  failed runtime yields a complete static page, pinned by a `javaScriptEnabled: false` end-to-end
  test and by a CSS assertion that no rule outside a keyframe declares `opacity`.
- **A designer cannot author a custom keyframe.** That is the cost of emitting only what a page
  uses and of being able to test the taxonomy against the stylesheet at all. Scroll-scrub and
  parallax are deliberately out; they need a different runtime and deserve their own ADR.
- **Animation config is cloned identically onto every repeat row**, because rows share attributes.
  Stagger is therefore a container-level setting computed from DOM index, capped so a long list
  does not leave its last row waiting.
- **`removeAttributes` is unusable on any node that might carry a `data-variable` resolver** unless
  it is passed `{ skipWatcherUpdates: true }`. It reads the previous attributes through
  `getAttributes()`, which evaluates resolvers, and writes the literals back — permanently
  unbinding them. `writeAnimation` is the first caller to hit this; anything that clears attributes
  in future has the same problem.
- **`prefers-reduced-motion` is now honoured**, in CSS and in the runtime's first statement. The
  public accessibility page has been corrected accordingly, and the remaining gap — Style
  Manager-authored `transition` values — is stated rather than papered over.
