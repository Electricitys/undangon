# 0043 — Snap guides are drawn from an event, not from GrapesJS' DOM

- **Status:** Accepted
- **Date:** 2026-08-24
- **Delivers:** the drawing half of Workstream D in
  [`features/editor-layout-model-build.md`](../features/editor-layout-model-build.md) §5.

## Context

Snapping was never the missing piece. `Dragger.snapGuides` runs whenever there are target
guides, its constructor defaults `snapGuides: {x: 5, y: 5}` and `snapOffset: 5`, and
`getElementGuides` emits six points per element — the four edges **plus `x` and `y`, the two
centre axes. So edge and centre snapping have always worked.** What was missing was any way
to see it happening.

Two things about GrapesJS' own drawing decided the shape of this:

- **Its guide lines are debug scaffolding.** `renderGuide` is gated on `opts.debug` and emits
  hard-coded `green`/`red` at `width: 100%`. Not an affordance, and not adaptable into one.
- **Its distance labels were already rendering, and nobody had noticed.** The research doc said
  this repo does not set `guidesInfo`, so no labels show. The repo does not — but **core does**:
  `tlb-move` passes `guidesInfo: 1` itself, as does `Droppable.handleDragEnter`. The
  `.gjs-guide-info` elements have been appearing on every designer drag, styled by the CDN
  stylesheet the provider loads.

So the work was mostly *suppression*, not enablement.

## Decision

### 1. Take the numbers, leave the DOM

`skipGuidesRender` guards `renderSingleGuideInfo` and **not** the `em.trigger('dmode:active')`
beside it. That asymmetry is the whole mechanism: with it set, GrapesJS computes every matched
guide and publishes the full geometry — `posFirst`, `posSecond`, `size`, `sizeRaw` — while
rendering nothing. `plugins/SnapGuides` draws its own overlay from that.

It is declared once in `default-options.ts` under `commands.defaultOptions`, so it covers the
block-drop path as well as the free drag; two visual languages for one behaviour would be worse
than either. ⚠️ The value is a **function that transforms options** — `Commands.run` does
`options = defaultOptions[id].run(options)`, not a merge — so writing it as a plain object would
silently discard `target` and the drag would do nothing.

### 2. The overlay portals into the **global** tools element

`getElementPos` reports guides in canvas space: zoom already multiplied in, frame offset already
added. `Canvas.getGlobalToolsEl()` is that same space, so every number is used exactly as it
arrives and the overlay does **no coordinate maths at all**. GrapesJS' own guide container lives
there too, which is the strongest evidence it is the right layer.

`size` is canvas px and is what to draw; `sizeRaw` is un-zoomed frame px and is what to *show* —
a designer measures the design, not the viewport.

### 3. The frame lives in a `WeakMap`, not in React state

`Layout` rebuilds `renderToCanvas` from a `useMemo` keyed on the editor context value, which
carries `isComponentSelected` and therefore changes on **every selection**. A drag begins by
selecting, so the overlay is unmounted and remounted mid-gesture: the instance that receives the
first `dmode:move` is not the one that renders the last. Same store shape as
`CanvasMenu/request.ts` and `Layers/drill.ts`, and the same reason.

### 4. ⚠️ A frame with no match does not clear immediately

**GrapesJS reports a match on alternating frames.** Measured over one snapped drag,
`guidesMatched.length` per frame was `[0,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0]`. That is not noise, it is
`Dragger.snapGuides` working as written: acquiring the lock sets `active`, the next frame's
`isPointIn(delta, trg.lock)` finds the pointer has moved on and releases it, and the frame after
re-acquires.

Mirroring it literally draws a rule that strobes — which is what GrapesJS' own labels do, and part
of why they read as debug output. So a match publishes at once and a miss only starts a 200ms
timer. Anything shorter than the hold is the release half of that cycle; genuinely leaving an
alignment clears a beat later, imperceptibly. `dmode:end` cancels and clears outright.

### 5. Designer mode only

`dmode:*` fires for the block-drop path too, but that drop goes through the flow Sorter, which
inserts by tree position and discards the dragged coordinates. An alignment rule there would
promise a placement the layout is never going to keep. A free drag is the only gesture whose
snapped position survives — the same gate `Resize` asks.

## Consequences

- **Nothing reaches a guest.** `environments: ["editor"]`, no `canvasCss` sheet, no affordance
  attribute, and the overlay is in the top document rather than in the frame — so it is outside
  the thumbnail clone and needs no entry in `strip-affordances.ts`.
- **The overlay is `pointer-events: none` throughout**, at `z-index: 30`. A rule the cursor could
  catch would break the drag it is describing, and `overlay/layers.ts` owns the 40/50/60 band.
- **Still blocked, and unchanged by this.** Multi-select drag — `tlb-move` moves
  `targets[targets.length - 1]` and ignores the rest, which is why `freeDragVerdict` returns
  `no("multi-select")`. Align/distribute depends on it. Arrow-key nudging is unblocked but not
  built.
- **One e2e assertion had to be rewritten for claiming too much.** "Does not leave GrapesJS' own
  labels showing", asserted at a single instant, passed against the *unfixed* config: on a frame
  with nothing matched, `hideGuidesInfo()` leaves them hidden whether or not we suppressed
  anything. It now samples every frame of a drag across the alignment, and was confirmed to fail
  with the suppression reverted.
