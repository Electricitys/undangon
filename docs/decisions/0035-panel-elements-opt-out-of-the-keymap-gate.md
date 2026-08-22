# 0035 — Focusable panel elements opt out of the keymap gate; `isInputFocused` is not overridden

- **Status:** Accepted
- **Date:** 2026-08-22
- **Closes** what [ADR 0029](./0029-a-handle-on-the-selection-and-a-drag-that-waits.md)'s companion
  work left open: `plugins/General` claimed ⌘D's `preventDefault` in the capture phase and left the
  gate itself alone, naming "a `<div tabindex>`, a `[role=menuitem]`, a Layers row" as the states it
  did not cover. This decides how they get covered.

## Context

Clicking a Layers row's **label** killed Delete, ⌘D, undo, redo, copy and paste until focus moved.
Clicking the same row's **gutter** left them working. Reported as "the hotkey does not work when I
click on the layer label".

Every editor shortcut — GrapesJS' own and the two this repo registers — is gated on one boolean:

```js
// grapes.mjs, KeymapsModule.add
var ableTorun = !em.isEditing() && !editor.Canvas.isInputFocused();
if (ableTorun || opts.force) {
  opts.prevent && canvas.getCanvasView()?.preventDefault(e);
  /* … run the handler … */
}
```

and `isInputFocused()` is:

```js
var toIgnore = ['body', ...this.config.notTextable];
var docActive = frame && document.activeElement === frame;
var focused = docActive ? doc && doc.activeElement : document.activeElement;
return focused && !toIgnore.some(function (item) { return focused.matches(item); });
```

Three properties of that, each load-bearing:

1. **`matches`, not `closest`.** Only the focused element's own selectors count.
2. **`notTextable` defaults to `['button', 'a', 'input[type=checkbox]', 'input[type=radio]']`.** A
   focused *button* is exempt; a focused `<div tabindex>` is not.
3. It reads the **top** document unless the `<iframe>` itself holds focus. So what a click in a panel
   focuses decides whether a shortcut aimed at the canvas fires.

Measured in the running editor (top-document `document.activeElement` after each click):

| click | active element | shortcuts |
|---|---|---|
| the canvas, or nothing yet | `IFRAME` → inner `BODY`, or `BODY` | work |
| a panel `<button>` — rail, viewport switcher, the indicator's name | that `BUTTON` | work |
| **a Layers row's label** | `div[data-slot=item-content][tabindex=0]` | **all dead** |
| **a Layers row's eye toggle** | the same `div` — a click on a non-focusable child delegates focus to its focusable ancestor | **all dead** |
| a rename box, or a Style Manager field | that `INPUT` | dead, correctly |

The row is focusable because `F2`/`Enter` need somewhere to land. So the feature that made the tree
keyboard-navigable is the same feature that silenced the keyboard.

⌘D is the confusing one: the capture-phase claim means Chrome never bookmarks, so the only symptom of
the gate refusing it was **nothing happening at all**.

## Decision

**Extend `notTextable` with an opt-in marker. Do not override `Canvas.isInputFocused`.**

```ts
// plugins/General/hotkeys.ts
export const KEYMAP_TRANSPARENT_ATTR = "data-keymap-transparent";

export const NOT_TEXTABLE: readonly string[] = [
  "button", "a", "input[type=checkbox]", "input[type=radio]",  // GrapesJS' own
  `[${KEYMAP_TRANSPARENT_ATTR}]`,                              // ours
];

export const keymapTransparent = (on = true) =>
  on ? { [KEYMAP_TRANSPARENT_ATTR]: "" } : {};
```

Set once, as `canvas.notTextable`, in `constants/default-options.ts`.

### Why not the override

An earlier attempt replaced `Canvas.isInputFocused` with `isTextEntry` applied to the focused
element. `hotkeys.ts` still described it in a header comment; the code had been abandoned, and
`focusedElement` sat unused with tests of its own. It is the wrong default, not merely dead:

**it inverts the question from *deny unless known safe* to *allow unless known text entry*.** A Radix
`[role=menuitem]`, a focusable dialog card, a `[role=slider]` and any future `tabindex` in the panels
would all become states in which Backspace deletes the selected component. One over-broad exemption
costs a designer their work; one missing exemption costs them a keystroke.

Opting in also keeps **one** focus test rather than two that can disagree, and leaves the decision
with the element that actually knows what it is.

### The marker is conditional: a row is transparent only while it *is* the selection

```tsx
<ItemContent {...keymapTransparent(selected)} tabIndex={0}>
```

Shortcuts act on the **selection**, not on the focused row, and the row is tabbable. An
unconditionally-marked row would mean `Tab`-ing through the tree left Backspace deleting whatever was
highlighted somewhere else on screen. Clicking a row selects it, so the reported case is covered and
bare keyboard focus is not.

### The row's own controls become buttons

The eye, pencil and padlock were `<div onClick>`s. As buttons they are exempt through GrapesJS' own
list — no marker involved — and they become keyboard-reachable, which they were not. This is the
mechanism `canvas-indicator.tsx`'s name button has always relied on without anyone noticing.

## Consequences

- Every keymap works from a selected Layers row: delete, duplicate, undo, redo, copy, paste.
- **Typing a layer's name is still opaque**, and by construction rather than by a special case: the
  rename `<input>` is a different element, and the gate uses `matches`, so a marker on its row cannot
  exempt it. `keymap-gate.test.ts` asserts exactly that, through the real GrapesJS method.
- ⚠️ **Supplying `notTextable` replaces GrapesJS' list rather than extending it.** `NOT_TEXTABLE`
  re-lists the four defaults for that reason, asserted from both sides — omitting `button` would
  silence every shortcut after a click on any button in the editor, with nothing to say so.
- A future focusable non-text element in the panels has to opt in. That is the intended cost: the
  alternative made it opt *out*, and forgetting an opt-out is a data-loss bug rather than a papercut.
- Not covered, and unchanged: the caret/icon gutter is still not keyboard-operable, and hiding a
  layer still also selects it. Both recorded in [`RISKS.md`](../RISKS.md).
