# 0033 — A bound field writes on two cadences, and never serialises the project to read one key

- **Status:** Accepted
- **Date:** 2026-08-21
- **Supersedes:** nothing. Replaces the single 400 ms debounce in
  `useRecordField`, and constrains every future listener on a GrapesJS `data` event.

## Context

Typing in the Content Fields **Sample** panel made the editor stutter, and the
obvious reading — "it updates on every change, so debounce it harder" — was wrong.
It was already debounced at 400 ms. A longer debounce would only have made the
freezes rarer, longer, and worse timed.

Measured on a synthetic template of **1,288 components and 1,718 style rules**, one
committed keystroke cost **259 ms** of model-layer work. Almost none of it was the
canvas.

### Where it went

`setSampleValue` does two writes, and each fires an event that wakes listeners
which then call `readContentFields(editor.getProjectData())`:

- `ContentFields/provider` — once.
- `ContentBinding/use-content-binding` — **once per rendered trait field**, so two
  to five times for a normal selection.
- The Data Sources panel's two listeners, when it is open.

And `readContentFields` reads exactly one thing: `dataSources[i].schema`.
`editor.getProjectData()` serialises **every component and every style rule in the
document** to produce it. Measured: **63 ms** per call, ~100% of it in
`getProjectData()`. Reading the source's `schema` attribute directly is
**0.004 ms** — the same object, since `commit()` writes it with
`ds.set("schema", …)`.

Three further costs rode along. `updateDataRecord` fired
`collection.trigger("data")` on every keystroke, which is *only* for the React
panels — GrapesJS' `DataResolverListener` subscribes to the **record's own**
`change` event, so the canvas never needed it. The provider's `sync` called
`setFields` with a fresh array every time, re-rendering the very form being typed
into and invalidating `repeatSignature`. And a repeater cell had **no debounce at
all**: each keystroke rewrote the whole row array *and* the schema, synchronously.

## Decision

**Two things: read the schema from the schema, and split the write by what the
designer is watching.**

### 1. `editorContentFields(editor)` on any editor event

`readContentFields(projectData)` stays, unchanged, for the render path and for
reading a stored record out of the database — there is no editor there. Everything
that runs on a `data` event uses `editorContentFields`, and both share one parser
(`contentFieldsFromSchema`) so they cannot disagree about what a field is. A test
asserts they return the same thing, including after a schema write.

### 2. Live and commit are different writes

| | fires | does |
|---|---|---|
| **live** | 120 ms after a keystroke | `record.set` only. The canvas follows; no panel wakes. |
| **commit** | blur, Enter, or 1200 ms idle | the panel-wide `data` event, and the durable write — in Sample mode, the field's `default`. |

A control that emits one already-settled value — a switch, a native date picker —
collapses the two, because there is no stream to debounce and waiting would only
make it feel broken. That classification is single-sourced in
`fields/commit-cadence.ts`, because Sample mode has two kinds of input and only one
of them can go through `recordBound`.

The idle commit is a safety net, not the main path, and 1200 ms is chosen so it can
**never fire between two keystrokes** — inter-key intervals are well under 300 ms
even at 40 wpm. What it catches is a value that arrives as a stream from something
that never blurs: the hue slider in `ColorControl`, the asset dialog in
`ImageControl`, a repeater cell whose row is deleted while it still has focus.

### 3. The panel does not re-render on a no-op

`setFields` is guarded by a comparison. The overwhelmingly common data event in
Sample mode is a *sample value* write, which changes no field definition at all.

## Consequences

- **One keystroke: 259 ms → 0.01 ms**; blur, which does the durable half, is
  0.03 ms. Both numbers are model-layer work on the 1,288-component document, and
  exclude React rendering and the canvas repaint — the point is that the O(document)
  serialisation is gone from both paths, not that the editor is now free.
- **The canvas still follows your typing.** This is deliberately *not* "update on
  blur": Sample mode exists so a designer can see the design fill in, and the live
  channel is cheap enough to keep. `LIVE_WRITE_MS` is one constant if that ever
  needs to become blur too.
- **Escape does not revert a content field**, unlike a style field. By the time you
  press it the value is already on the canvas, so reverting would undo a visible
  change with no visible cause. Undo is the way back.
- **Dirtiness must be measured against the last *committed* value, never against
  the store.** A live write makes the store agree with the draft while the durable
  write is still owed. The first version of this deduped against the store and
  silently dropped every schema write — canvas right, nothing persisted. It has a
  test, and a `RISKS.md` entry, because it is invisible from the outside.
- **A control that renders a text input and does not spread
  `onBlur`/`onKeyDown` opts itself out of commit-on-blur**, and its edits land only
  on the idle timer. Nothing enforces that; `ValueControlProps` says so.
- **`getProjectData()` in a listener is now a known trap** rather than an ambient
  cost — see `docs/RISKS.md {#getprojectdata-is-o-document}`. Two other listeners
  in the Data Sources panel still take the slow path; they are only mounted while
  that panel is open, which is why they are recorded rather than changed here.

## Alternatives rejected

**Update the canvas only on blur** — what was originally asked for. It treats the
symptom: it makes the freezes less frequent without making any of them cheaper, and
it moves them onto the designer's click, which is the worst place for them. It also
gives up the live preview that is Sample mode's entire reason to exist. Adopted
only for the *durable* half, where it is genuinely free.

**A longer debounce.** Same objection, and it was the status quo at 400 ms.

**Memoise `getProjectData()`.** Invalidating it correctly means knowing every
mutation that can change any part of the project — which is every mutation. The
cache would be either wrong or useless.

**Cache the parsed fields in the provider and have consumers read the context.**
Right shape for the panel, wrong for `use-content-binding`, which renders in the
Trait Manager outside `ContentFieldsProvider` — that is exactly why
`record-writer.tsx` exists rather than a second provider. A function that reads the
source directly needs no context at all.

**Move the schema write to save time.** Tempting, and it would remove the durable
cost from editing entirely — but a designer who fills in Sample mode and closes the
tab without saving would lose it silently, and the value is the field's shipped
default, not a preview. Losing it is a worse failure than a slow write.
