# 0042 — A drag moves a constraint's numbers, and never its mode

- **Status:** Accepted
- **Date:** 2026-08-24
- **Closes:** the remaining piece of Workstream C that
  [ADR 0041](./0041-a-constraint-is-recovered-from-its-own-declarations.md) recorded as open — *"the
  drag does not yet route through `constraintStyleFor`"*.

## Context

ADR 0041 shipped per-axis constraints that store nothing: five states per axis, each compiled to
plain CSS, with `readConstraint` recovering the mode from the declarations themselves. The constraint
pad writes them correctly.

The canvas did not. The free-position drag went through `dropStyleFor`, which emits `left` and `top`
and nothing else — so the first drag on a right-docked element wrote `left`, the element read back as
a `start` pin, and the dock was gone. Same for a stretch, a scale and a centring. Two writers of the
same four declarations, disagreeing about the same document, on the surface a designer uses most.
That is precisely the "one writer, three surfaces" invariant the workstream exists to hold.

## Decision

### 1. A drag recomputes a constraint's numbers and preserves its mode

Figma's rule, and it needs no new vocabulary: the mode is read once per gesture with
`readConstraint`, and every write in that gesture emits the declarations *that* mode is made of. A
right-docked element stays right-docked with a new `right`; a scaled one keeps both edges
proportional.

The alternative — let the drag decide the mode from where the box ended up — was rejected on the
same ground ADR 0041 rejected a stored attribute: the declarations already say what the mode is, and
a second opinion about it is a second source of truth.

### 2. A drag writes edges only — never the size, never the margin

`dragConstraintStyleFor` delegates to `constraintStyleFor` and then **selects keys in**: the near
edge unless the mode is `end`, the far edge when the mode moves it. Selected in rather than deleted
out, so a property `constraintStyleFor` grows later cannot leak onto a drag.

Two of the declarations it drops are dropped for reasons that already have their own ADRs:

- **The size.** `constraintStyleFor` states `width` for a start or end pin on `x`, which is right
  when a designer picks a mode and wrong from a gesture. The project stylesheet is *unlayered* while
  Tailwind utilities sit in `@layer utilities` ([ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md)),
  so a width frozen by a drag would outrank `w-xs`, `size-full` and every `md:` override — on the
  canvas *and* the published page, at every viewport, permanently. That is the exact failure this
  plugin's `onStart` override already exists to prevent, and one drag would have reintroduced it.
- **The margin.** `constraintStyleFor` clears `margin-inline`/`margin-block` unconditionally, which
  is correct when the designer has just asked for a different mode. From a drag it would silently
  delete an author's own margin on every gesture.

### 3. The far edge moves by a delta, and is never re-derived from a size

`end = origin.end - (start - origin.start)`, where both origin values are *used* values read from
computed style once per gesture, in one coordinate space.

The obvious alternative, `frameSize - start - size`, inherits two already-recorded bugs.
`RISKS.md {#percentage-basis-mismatch}`: a used `left` is padding-box relative while
`getBoundingClientRect()` is the border box, so on a bordered frame the far edge lands wrong by the
border width — and because a drag writes it, that surfaces as a **jump on mouseup**, not a quiet
round-trip drift. And `{#rotated-element-measurement}`: a rotated element measures as its inflated
axis-aligned box. The delta form has neither, because it never reads a size at all. `frameSize`
survives only as the basis for a percentage, which is where it already was.

### 4. Mid-drag and the final write emit the same declarations

The cheaper design — move `left` per frame, write the whole constraint once on release — is not
available. Writing `left` on an element whose rule still says `right: 40px` leaves it
over-constrained with `width: auto`, so the browser honours both edges and visibly **stretches** the
box under the cursor for the entire gesture, snapping back on release. Four properties per frame
instead of two is the cost, and it is not a real one.

`partial` still gates `avoidStore`, so a whole drag remains one undo entry.

### 5. A centred axis is immovable

`margin-inline: auto` centres a box; it carries no offset, so there is no number a drag could move.
`dragConstraintStyleFor` returns `{}` for that axis and the drag writes nothing on it.

Two alternatives were considered and rejected:

- **Demote to a start pin** — the box moves, and the centring is destroyed silently. That is the
  behaviour this ADR exists to remove, not a fallback to keep.
- **Keep the mode, encode the offset** as an asymmetric pair of insets. `readConstraint` would then
  read it back as a `stretch` — a genuinely different constraint — so this would need the stored
  vocabulary ADR 0041 measured its way out of needing.

Decided by `hasCompetingAnchor`'s house rule, which is the same trade in the same domain: a false
negative costs a nudge the designer sees and undoes; a false positive is the failure that does not
announce itself. An element that will not move is visible; a constraint quietly rewritten is not.

### 6. The unit is read off the edge the mode actually pins

`constraintUnitFor(axis, mode, specified)` — `right`/`bottom` for an `end` pin, `left`/`top`
otherwise. The drag read only `left`/`top`, and a right-docked element has no `left` to read, so
`dragUnitFor` fell back to `%` and the first write converted a px dock into a proportional one. The
pad had this right already; the function is that logic lifted out of it, so there is one answer
rather than two.

## Consequences

- **Plain `start` drags are byte-for-byte identical to today.** Guarded by the two pre-existing e2e
  assertions — the width freeze and the "no px width in the rule" check — which had to stay green.
- **`dropStyleFor` is deleted.** It had one production caller and this replaces it. Its five
  behavioural assertions are ported onto `dragConstraintStyleFor`'s `start` cases.
- **An element with both edges in its `#id` rule now drags as a stretch.** A designer who typed into
  both the `left` and `right` fields previously got a drag that wrote `left` and resized the box; it
  now moves both edges and preserves the width. A fix, but a behaviour change for saved documents.
- **A class-anchored element is still not a constraint.** `readConstraint` sees `#id` declarations;
  `right-4` and `inset-0` are invisible to it, so such an element reads as `start` and the drag still
  clears the anchor with `right: auto` on the final write. That path is kept deliberately — it is the
  class-shaped half of the same question — and recorded in `RISKS.md {#class-anchor-not-a-constraint}`.
- **The mode is read across every breakpoint, not the selected one.** `specifiedStyles` returns all
  media, so `readConstraint` answers with the widest declaration. The same flaw already existed in
  `dragUnitFor` and the pad, where it costs a wrong unit; here it costs the wrong *property*.
  Recorded in `RISKS.md {#constraint-reads-every-breakpoint}` rather than fixed, because the fix is a
  media-truncated `specifiedStyles` variant that touches four callers.
- **A centred element will generate a bug report.** It does not move under the cursor and nothing on
  the canvas says why. `RISKS.md {#centred-axis-immovable}`; the fix is a per-axis drag label, which
  needs Workstream D's canvas chrome.
