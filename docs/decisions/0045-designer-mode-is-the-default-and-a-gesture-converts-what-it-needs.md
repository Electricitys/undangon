# 0045 — Designer mode is the default, and a gesture converts what it needs

- **Status:** Accepted — **§1 superseded by
  [ADR 0047](./0047-the-container-decides-the-gesture.md)**: the conversion-on-drag is now scoped
  to freeform containers; a drag in a layout container re-orders through the flow Sorter again.
- **Date:** 2026-08-24
- **Amends:** [ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md) — two of its
  consequences ("refusals fall through to the Sorter", "the mode is off on every open") are
  narrowed and inverted respectively, for the reasons below.

## Context

The editor had Figma's pieces — free drag, resize, constraints, snap guides — but not Figma's
entry. Designer mode was default-OFF; freeing an element took a right-click action; and the
`position` property was a four-keyword radio no design tool shows. Figma's model, distilled:
**free position is the default state, drag always moves, flow is the opt-in.** Getting an element
moving took three deliberate acts here and zero there.

## Decision

### 1. Dragging a static element converts it, then moves it

In designer mode, Hook A runs the same measured conversion the *Free position* menu action runs —
the element keeps its exact place, seeded as percentages, the parent framed — re-reads the verdict,
and the drag proceeds. Select and drag is the whole gesture.

**This narrows ADR 0027's fall-through for exactly one refusal.** `not-positioned` converts and
proceeds; locked, in-repeat, fluid-viewport, fixed and multi-select still fall through to the flow
Sorter, because those are states a gesture must not silently change. The ordering of
`freeDragVerdict` is what makes one gate enough: every check `canFreePositionNow` would refuse runs
*before* `not-positioned`, so anything reaching that verdict is convertible.

**Undo is two entries, deliberately.** The conversion is one (its own `um.stop()`/`um.start()`
pair), the drag another. Coalescing was rejected twice over: holding the undo tracker open across a
gesture that can end anywhere — mouseup outside the canvas, Escape — is the leak the constraint
pad's docblock warns about; and marking the conversion `avoidStore` would let an undone drag strand
a half-conversion, since the drag's own writer emits edges only. First ⌘Z returns the element to
where the drag picked it up, still free; the second restores flow. An Escape-cancel mid-drag leaves
the element freed but unmoved (`Dragger.stop` restores `left`/`top` only) — accepted, one ⌘Z away.

The canvas stops telling the designer to do what the gesture now does: a static-but-freeable
element is stamped `data-srg-drag="auto"`, gets `cursor: move` and the hint *"Drag to place it
freely"* — with **no resting outline**, which would be noise on every static box in the document.

### 2. The `position` radio becomes the question it was answering

The Design panel's four-keyword radio is replaced by one *Free position* switch. ON runs the
measured conversion; OFF writes an **explicit `position: static`** — never a deletion, because a
cleared declaration cannot beat a Tailwind `absolute` class or a rule on another breakpoint, and
either would leave the switch visibly stuck ON. The insets and axis margins are cleared; the seeded
`width` and the parent frame's `relative`/`aspect-ratio` are deliberately untouched — other
children may hang off that frame, and one child's toggle must not reach a second component.

`relative` and `fixed` survive in the CSS tab, where the property is still declared. The switch
renders nothing where `FREE_POSITION_ELEMENT_COMMAND` is not registered, so the invitation editor
never shows a control that could not work — customers reach `position` through the CSS tab, an
accepted product call.

### 3. Designer mode is on at load, and remembered nowhere

Armed on `editor.on("load")` inside the FreePosition plugin, which self-scopes twice: the plugin is
only in the template and block editor sets, and — **measured, not assumed** — a headless editor
never fires `load` at all, because `ready` requires `readyCanvas` and headless renders no canvas.
The render path and every headless test are unaffected by construction.

This inverts ADR 0027's "the mode is off on every open". What that consequence protected —
customers not inheriting the mode — is protected by the plugin set instead, which is where the gate
had already moved. No persistence, deliberately: the mode is the editor's identity now, and
remembering the per-session escape hatch would make the default quietly stop being one.

### 4. Arrows nudge, 1px and Shift-×10, through the drag's own writer

`nudgeStyleFor` delegates to `dragConstraintStyleFor`, so a nudge inherits everything
[ADR 0042](./0042-a-drag-moves-a-constraints-numbers-and-never-its-mode.md) settled: a right-docked
element nudges its `right`, a scaled one keeps both `%` edges, the authored unit survives, and a
centred axis refuses with an empty write — the drag's immovability, shared. The ×10 multiplier is
`stepFor`'s, so Shift means one thing whether the focus is a field or the canvas.

**No auto-free on a keypress.** A drag converting a static element is a visible gesture; a keypress
doing it would be an invisible surprise. Each press is one undo entry; burst coalescing is deferred
(`RISKS.md {#identical-commit-no-undo}` collides with the obvious implementation).

## Consequences

- **The biggest behavioural change, verbatim:** in designer editors, drag-reordering a *static*
  element through the flow Sorter is gone — a drag frees it instead. Reordering is the Layers
  panel, or toggle the mode off for the session.
  *Reversed by [ADR 0047](./0047-the-container-decides-the-gesture.md): the Sorter is back for
  layout containers; conversion-on-drag survives only inside freeform ones.*
- **Two undo entries per auto-free drag** — `RISKS.md {#auto-free-two-undo-entries}`.
- **Arrows never scroll the canvas** while a non-text element has focus in a designer editor —
  `RISKS.md {#arrow-keys-claimed-in-designer-mode}`.
- **The mode toggle's meaning flipped in every e2e spec** — the enable-clicks are gone, and
  removing them surfaced a latent race: the click's round-trips had been letting the frame settle,
  and a right-anchored element measured "before" geometry at an intermediate frame width.
  `openTemplate` now waits for the device width, the settled-geometry discipline.
- **`FREE_POSITION_ELEMENT_COMMAND` lives in `free-position-gate.ts`** beside the mode command, for
  the reason that module exists: panel code reads it without importing the plugin.
