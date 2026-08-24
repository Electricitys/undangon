# Animation — motion that cannot cost you the page

> The part most likely to be re-litigated: **nothing is hidden by static CSS.** An element waiting
> to enter is paused at frame 0 of its own animation, and only the runtime can put it there. If you
> ever find yourself adding an `opacity: 0` rule to the stylesheet, stop — that rule publishes a
> blank wedding invitation for every guest whose browser blocked the script.

## The problem

Nothing in the product moved. A designer could type `transition` and `transform` into the Style
Manager's "Extra" sector, and that was all — there was no way to author `@keyframes`, no scroll
trigger, no ambient motion. For a wedding-invitation builder that is a conspicuous hole: motion is
most of what separates a template that feels expensive from one that feels like a web form.

The ask was Framer's model: a trigger, plus an **entering**, **loop** and **leaving** animation,
chosen from presets and adjustable.

## What was built, and what was not

**Built.** Ten entrance presets, eight ambient loops, four exits, four named easing curves, three
triggers, and per-slot duration / delay / distance / direction / intensity. A container-level
stagger for repeats. An Animation panel in the editor's right sidebar. A canvas replay on every
parameter change, and a top-bar toggle that plays the whole page.

**Not built, and the reasons are in [ADR 0015](../decisions/0015-animation-is-attributes-and-one-stylesheet.md):**
scroll-scrub and parallax (a different runtime, its own device risk, its own ADR), designer-authored
custom keyframes (the closed taxonomy is what lets a page ship only what it uses), and
letter-by-letter text reveal (DOM surgery inside nodes that may be `data-variable`-bound).

**Considered and rejected.** Tailwind `animate-*` utilities: `tailwind-runtime.ts` compiles from a
utilities-only entry with no `tw-animate-css`, so those classes render on the canvas and publish
inert — the exact bug that file was written to prevent, in a new coat. GrapesJS traits: the trait
manager is a hand-rolled switch with no slider, no grouping and no conditional visibility, and
traits would have to be patched onto every component type, missing whatever the marketplace
registers later.

## The shape

> **Updated 2026-08-25** by
> [ADR 0046](../decisions/0046-a-typed-time-is-free-and-any-container-can-deal-the-cards.md), in two
> places. **Time fields accept `ms` and `s`** (`1.5s`, `.5s`, `+200`) and may be typed past the
> slider up to `TYPED_MAX` — 30s duration and delay, 60s loop, 5s stagger. Storage is unchanged:
> bare canonical milliseconds, because the runtime appends the unit itself and `applyStagger`
> `parseFloat`s the property it wrote. **And `data-anim-stagger` is offered on any container** that
> owns two or more animated descendants, not only on repeats — the runtime always supported it, the
> panel did not. A stagger of zero now clears the attribute instead of writing an inert `"0"`; the
> tail cap is 8s and the row limit 40, both raised from repeat-row values.

### Where the configuration lives

`data` is closed at the top level in three schemas at once and the zod save schemas strip unknown
keys *silently*. So animation rides on component **attributes**, which are open, already serialize,
and already travel with a block a designer sells.

```
data-anim-trigger   = load | view | cover            (default: view)
data-anim-in        = rise | fade | drift | …
data-anim-in-opts   = "d:900,dl:0,e:gentle,dist:24,dir:up,i:50"
data-anim-loop      = float | breathe | sway | wiggle | glow | twinkle | nudge | kenburns
data-anim-loop-opts = "d:4000,i:50"
data-anim-out       = fade-out | sink | shrink | blur-out
data-anim-out-opts  = "d:500,dist:16"
data-anim-replay    = "1"
data-anim-stagger   = "80"      (on a container)
```

Options are packed because three slots × six parameters is twenty attributes on one element, and a
repeat clones every one of them onto every row. Only non-default values are written, so an element
on the defaults carries no opts attribute at all.

`data-anim-state` and `data-anim-ready` are written by the runtime onto raw DOM and never reach the
model.

### How it reaches a published page

`collectAnimationAssets(html)` scans the rendered markup for preset ids — the same shape as
`compileTailwindFor`, and for the same reason: nothing scans the database. It returns `null` when
the page animates nothing, so such a page publishes byte-identical to before this feature existed.

`render-public-project.tsx` emits the script **before** the markup and the CSS **after** the
project's own rules:

```
`${script}<style>${utilities}${css}${animationCss}</style>${html}`
```

The script position is load-bearing: it stamps each element as the parser produces it, so nothing
is ever seen and then hidden. GrapesJS puts component scripts at the *end* of the document, which
is why this one does not go through that channel.

### The hidden state

```css
[data-anim-in][data-anim-state="pending"],
[data-anim-in][data-anim-state="entering"] { animation-name: var(--ain-name); … ; animation-fill-mode: both }
[data-anim-in][data-anim-state="pending"]  { animation-play-state: paused }
```

A paused animation with `fill-mode: both` renders its `from` frame. Three properties fall out:
no JavaScript means no hidden elements; animated values outrank normal declarations so a
designer's `#id { opacity: 1 }` cannot defeat it; and `var(--ain-name)` unset computes to `none`,
so a stray state attribute animates nothing.

### Where preset meaning lives

All of it in `animation-css.ts`. The runtime is serialized with `String(fn)` and cannot import, so
a preset table inside it would be an uncheckable second copy of the vocabulary. Instead it writes
generic custom properties and the stylesheet derives the rest:

```css
[data-anim-in="blur"] { --ain-name: srg-anim-blur; --ain-b: calc(var(--ain-i, 50) / 100 * 16px) }
```

Its easing curves and slot defaults are serialized into the call from `vocabulary.ts`, so those do
not drift either.

### The canvas

Animations **never** run on the canvas by themselves. An entrance is an invisible element, and an
invisible element is unselectable and undraggable — the one failure that would sink the feature.
The gate is the same `data-anim-state`, and the plugin only writes it inside its two commands:

- `anim:replay` — plays **one slot** of the selected element. The panel calls it, debounced 250 ms,
  on every parameter change, for whichever slot is being edited: replaying the entrance after a
  loop-speed change would show the wrong animation and stop the loop being tuned.
- `anim:clear` — stops a preview and returns the element to its resting state.
- `anim:preview` — a `run`/`stop` toggle in the top bar that runs the real runtime over the canvas.
  Selecting anything stops it.

A **loop is the reason `slot` exists**. It is infinite, so there is no `animationend` to settle on
and a one-shot "play" can never show it — its control is a toggle that leaves the animation running
while the designer adjusts speed and intensity. Every slot has a play control on both its collapsed
row and its open editor.

Every numeric control is a slider **and** a typed field. The slider snaps to its step — 50 ms for a
duration, 4 px for a distance — so 725 ms was not expressible at all. The input keeps its own draft
string while focused, because a controlled field that reformats on each keystroke fights the person
typing, and commits on blur or Enter through the same `clampToRange` storage uses. A field that
accepted a value `decodeOpts` would clamp away would be showing a number that quietly changes when
the document is reopened.

The stylesheet gets to the canvas through the `canvasCss` editor config rather than a `<style>`
appended on `canvas:frame:load` — `FrameView.renderBody` rewrites the frame on every render, and
the appended tag lost that race.

### Behaviour rules

| # | Rule |
|---|---|
| E1 | Entrance and loop are sequential. The loop starts on the entrance's `animationend`; every loop keyframe begins and ends at identity, so the handoff needs no reset. |
| E2 | An exit runs only from `idle` or `looping` — a fast scroll cannot cross-fade an element against its own entrance. |
| E3 | An exit forces **Replay** on. Without it, a guest who scrolls back finds a permanently faded-out element. |
| P1 | An animated child of an animating ancestor waits for it, then applies its own delay. Two entrances at once multiply their opacities. |
| P2 | A loop inside a loop is refused. Compounded infinite transforms are unpredictable and cost double. |
| C1 | While a `.srg-dialog[data-open="true"]` exists, **everything** stays pending. The cover is `fixed inset-0`, so an IntersectionObserver reports the whole page as visible beneath it. |
| C2 | Elements inside the cover are exempt and play on load. |
| R1 | Animation inside a repeat applies to every row — rows share one attributes object. |
| R2 | Only the container owns stagger; `delay = base + index × step`, index from DOM position. |
| R3 | The stagger tail is capped at 600 ms, and forced to 0 past 15 rows. |

### Reduced motion

`@media (prefers-reduced-motion: reduce) { … { animation: none !important } }`, and the runtime
returns in its first statement. `animation: none` alone is enough — with no animation applied an
element renders exactly as its own CSS declares — so nothing forces `opacity` and a designer's
intentional half-opaque overlay survives.

Shipping this is what let [`accessibility`](../../apps/web/app/\(public\)/\(legal\)/accessibility/page.tsx)
stop admitting that motion ignores the setting. The remaining gap — Style Manager-authored
`transition` values — is still stated there, because it is still true.

## The traps

- **`removeAttributes` destroys `data-variable` resolvers.** It reads the previous attributes
  through `getAttributes()`, which *evaluates* them, and writes the literals back. `addAttributes`
  goes through `dataResolverWatchers.getValueOrResolver` and is safe. Removal needs
  `{ skipWatcherUpdates: true }`. Animating a block containing a countdown would otherwise unbind
  its date, permanently and silently.
- **`addAttributes({ key: undefined })` is not a removal.** The key vanishes from `getAttributes()`,
  from `getHtml()` and from the saved JSON — `JSON.stringify` drops undefined values — but it stays
  in the model, and `ComponentView.updateAttributes` writes it to the canvas DOM as the literal
  string `"undefined"`. It looked correct in every headless test.
- **`requestAnimationFrame` does not fire in a tab that is not rendering.** An invitation opened
  from a WhatsApp link often lands in a background tab, and relying on rAF alone left every
  `load`-triggered element invisible until the guest focused it. There is a 60 ms timer backstop.
- **`TooltipTrigger asChild` overwrites `data-state`.** Radix's tooltip merges its own
  open/closed `data-state` onto whatever it wraps, so composing it directly onto a `TabsTrigger`
  clobbers the `data-state="active"` that Tabs sets — and every `data-[state=active]:` style
  silently stops matching. The tab still changed the value; it just never *looked* selected, which
  reads as "clicking does nothing". Hang the tooltip off a wrapper `<span>`, never off a component
  that sets its own `data-state`.
- **The canvas preview has to resolve the custom properties itself.** Setting `data-anim-state` is
  not enough: the numbers live in `--ain-d`, `--alp-i` and friends, which only the runtime writes
  from the attributes. Without that step the stylesheet fell back to its defaults, so a designer
  typed a 6350 ms speed, pressed Play, and watched it run at 4 s — which makes every control in the
  panel a guess. `anim:replay` calls the real runtime with `{ only: el }`, a branch that resolves
  one element's variables and arms nothing, so there is no second copy of that mapping.
- **`animationend` is not guaranteed.** The canvas replay caps itself at 4.5 s regardless, because
  the alternative is an element stuck invisible in the editor.
- **That 4.5 s cap will kill the *next* preview if it is not cancelled.** Playing the entrance and
  then starting the loop a moment later looked right for four seconds and then stopped dead — the
  entrance's settle timer was still armed and cleared the state the loop was running on. Each
  preview now disarms whatever the element had scheduled before arming its own.
- **The runtime has to be disposable.** `anim:preview` runs it on a document that outlives the
  preview; without teardown its IntersectionObserver re-stamps elements the designer just cleared.
- **Comments ship.** `String(fn)` returns source text, so every comment in `runtime.ts` would be
  downloaded by every guest. `stripForInlineScript` removes comments and indentation — about 14 KB
  down to 10 KB — while keeping newlines, so automatic semicolon insertion behaves as written.

## Where things are

| Path | What |
|---|---|
| `packages/editor/src/animation/vocabulary.ts` | Presets, params, encoding, `readAnimation` / `writeAnimation` |
| `packages/editor/src/animation/animation-css.ts` | The stylesheet builder — all preset meaning |
| `packages/editor/src/animation/runtime.ts` | The serialized runtime and its comment stripper |
| `packages/editor/src/animation/collect.ts` | What a rendered page needs, or `null` |
| `packages/editor/src/plugins/Animation/` | The two canvas commands |
| `packages/editor/src/components/Editor/components/AnimationManager/` | The panel |
| `packages/editor/src/components/Editor/constants/default-options.ts` | `canvasCss` — the canvas stylesheet |
| `apps/web/components/pages/public/render-public-project.tsx` | The injection point |

## Tests

```bash
pnpm --filter @repo/editor test
```

`animation-css.test.ts` is the one to keep: it asserts every preset has a keyframe and every
keyframe is referenced (the drift guard), that no rule outside a keyframe declares `opacity`,
`transform`, `filter` or `clip-path` (the no-JavaScript guard, pinned in CSS rather than only in
the runtime), and that the emitted script still parses after stripping. `persistence.test.ts`
covers the resolver and `"undefined"` traps above.

```bash
pnpm --filter web test:e2e -- animation
```

Three of those tests exist for one failure mode: `javaScriptEnabled: false`, `reducedMotion:
"reduce"`, and the runtime-position check all prove that a page which cannot animate still renders
complete.

## Not built, deliberately

The first two are **deferred, not refused** — they are scoped and sequenced in
[`ROADMAP.md` → Animation, phase 2](../ROADMAP.md#animation-phase-2). Start there rather than here.

- **An animation *editor*.** Today a designer picks a preset and turns dials; authoring a curve,
  saving a tuned configuration, or writing a keyframe is not possible. The roadmap breaks this into
  four stages, cheapest first, and flags the last one — custom keyframes — as the one that actually
  breaks the closed-taxonomy model and needs an ADR superseding part of 0015.
- **Scroll-scrub / parallax.** `animation-timeline: view()` with a rAF fallback is a different
  runtime with real jank risk on a mid-range Android, and needs a budget of its own because the
  existing one assumes an animation ends.
- **`EDITOR_SPEC` knows nothing about `data-anim-*`**, so the AI generator lands a template
  completely still. Independent of both items above and much cheaper than either.

Genuinely refused, for now:

- **An in-page motion toggle.** The OS setting is the control; a per-invitation switch would be a
  visible control on a design the designer owns, and would need persistence.
- **Hover and click triggers.** Invitations are opened on phones. A control that does nothing on
  the target device is the kind of promise this codebase does not make.
