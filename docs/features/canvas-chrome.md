# Canvas chrome — one indicator, one menu, one action vocabulary

What the editor draws *around* a component, and where the actions on a component live.
The decision behind it is [ADR 0028](../decisions/0028-canvas-chrome-is-one-docked-indicator.md).

## The shape

| Surface | Where | What it carries |
|---|---|---|
| **Canvas indicator** | docked above the frame, in the canvas column | icon · name (rename in place) · ancestor breadcrumb · `⋯` actions |
| **Canvas right-click** | at the pointer, inside the frame | the same actions, plus *Select parent* |
| **Layers row right-click** | on the row | the same actions, plus *Rename* and *Look inside* |
| **Layers row, in place** | on the row | rename · lock · visibility, as three real `<button>`s |
| **Content field row** | `⋯` and right-click | its own four actions, same renderer |

The Layers row's three in-place controls are buttons rather than `<div onClick>`s for two reasons at
once: they are keyboard-reachable, and a focused `<button>` does not silence the editor's keyboard
shortcuts the way the focusable row itself did
([ADR 0035](../decisions/0035-panel-elements-opt-out-of-the-keymap-gate.md)). ⚠️ The expand caret is
still neither — see [RISKS](../RISKS.md#layer-gutter-dead-zone).

### A row is always one line

⚠️ **`flex-nowrap` and two `min-w-0`s, and all three are load-bearing.** A row's indent is
`level * 10px` with no cap, so a deep one is genuinely wider than the panel — and `Item`'s shared base
variant carries `flex-wrap`, so it *folded*: the label dropped underneath its own gutter, which also
shrank the drag target, since `data-layer-item` is on the content half.

`truncate` on the label alone cannot save it. `truncate` means `white-space: nowrap`, so the label's
**min-content** width is the whole string, and a flex child's `min-width: auto` resolves to exactly
that — nothing in the chain could shrink. `min-w-0` on `ItemContent` *and* on the inner row div is
what finally lets the ellipsis happen; one unshrinkable link is enough to break the line.

The `flex-wrap` override is local rather than a change to `itemVariants`, because
`asset-library/asset-grid.tsx` **depends** on the base wrapping to stack an `ItemHeader` over an
`ItemFooter` inside one row-direction `Item`.

Whatever still overflows after that scrolls: the Layers panel is the only one in the editor with a
horizontal scrollbar, and `plugins/Layers/content.tsx` explains why the scrolling has to happen at
the `ScrollArea` viewport rather than on the tree div inside it.

All four render **one descriptor list**. `components/ComponentMenu/` owns it:

- `component-actions.ts` — `componentActions(editor, component)`, the availability rules
  (`canWrap`/`canDuplicate`/`canDelete`/`canSaveAsBlock`/`canHide`/`canDrill`), read off the same
  `removable`/`copyable`/`draggable` flags GrapesJS' own toolbar consulted.
- `component-menu-actions.tsx` — `componentMenuActions(editor, component, surface)`, the list.
- `menu-action.tsx` — the `MenuAction` descriptor and `MenuActions`, which renders it through
  either Radix primitive set. Radix's context and dropdown menus are different component trees, so
  a descriptor plus a `primitives` object is what stops the surfaces drifting.

Two rules the list keeps, both inherited from the toolbar it replaced:

1. **An item that cannot work is not shown.** A repeat's template item is never offered *Delete*
   ([ADR 0014](../decisions/0014-a-repeat-template-item-is-never-unlockable.md)); a locked block's
   internals get no *Duplicate* and no *Wrap in box*; the page wrapper gets nothing at all — which is
   also the signal the canvas handler uses to leave the browser's own menu alone.
2. **The lock resolves upward.** Right-click the heading you have just found you cannot move, and
   the key you are offered is the block's.

## The canvas menu

`plugins/CanvasMenu/`. Two halves, because a `contextmenu` handler must decide **synchronously**
whether the browser's own menu appears and React state cannot answer inside the event.

- `grapesjs-plugin.ts` — the gesture. Binds `contextmenu` on the frame's document, re-bound on
  `canvas:frame:load` (a device or page switch builds a new document; the old listener dies with the
  old one, which is why there is no teardown).
- `canvas-menu.tsx` — a controlled Radix `DropdownMenu` anchored to a 0×0 `position: fixed` span.
  `ContextMenu` cannot be opened programmatically, and the gesture starts inside an iframe.

### Four things that are each a bug if you change them

**The request lives in a `WeakMap`, not in React state.** `Layout` builds its `renderToCanvas`
renderer inside a `useMemo` keyed on the editor context value, and that value changes on **every
selection**. React therefore unmounts and remounts every canvas overlay — and a right-click
*selects*. Held in `useState`, the menu's own request was reliably discarded between the click and
the next render: the instance that received the event was never the instance that rendered. See
`plugins/CanvasMenu/request.ts`.

**An action clears the request before it runs.** Same reason: most actions change the selection, so
the overlay remounts, reads the store on mount and reopens the menu over whatever just happened.

**The RTE guard asks the DOM, not the model.** `contenteditable="true"` on or above the target is
the same signal the browser reads to decide whether its menu offers spellcheck. `editor.getEditing()`
is unreliable in both directions around a right-click, because `disableEditing` is `async`: stale
for a task after editing ends, and *already cleared* by the time `contextmenu` fires after the
right-button `mousedown`. That second case is not theoretical — it was caught in the browser, with
the menu opening over live editable text.

**Coordinates scale.** The canvas is not 1:1: `plugins/CanvasViewport` fits every fixed device, so a
390 px Mobile frame is drawn at roughly 0.76 and panned. `frame-to-screen.ts` derives the factor
from `frameRect.width / frameEl.offsetWidth`, which folds in both the zoom and the pan without
knowing how either is implemented.

**Element → component** is `Utils.helpers.getComponentModel` plus a `parentNode` climb — *the same
function core's click-select uses*, so the menu and a left-click cannot disagree about what was hit.
A `textnode` owner is demoted to its parent, because every item in a menu built for one would be a
refusal. Pinned by a canary test, since `Utils.helpers` is a typed bag rather than documented API.

## The indicator

`components/Editor/components/Canvas/canvas-indicator.tsx`, mounted above `<Canvas />`.

- **It never unmounts.** Deselected it keeps its height and says "Nothing selected" — a bar that
  came and went would reflow the canvas on every click, which is the original complaint in a
  different costume. Pinned in the browser check by comparing its bounding box before and after a
  selection.
- **Actions are anchored right.** The breadcrumb and the name both change width with the selection;
  buttons after them would move on every click.
- **The breadcrumb is not isolation mode.** It is `parents()` read at render — no mode, no stack, no
  dimming, nothing written. `block-locking.md` records isolation as deliberately not built and that
  still holds. It does give the first canvas-side answer to
  [`{#embed-not-clickable}`](../RISKS.md#embed-not-clickable).
- **Renaming** goes through the same `renameLayer` the Layers row uses, so the same rules hold:
  typing the derived name back is a reset, clearing `unset`s rather than storing `""`.

## What was removed

| Gone | Switch | Replaced by |
|---|---|---|
| Floating toolbar | `showToolbar: false` | the indicator's `⋯` and the right-click menu |
| Hover name badge | `canvas.customSpots.hover` | the indicator's name |
| Hover highlighter | (collateral of the above) | `components/Editor/canvas-hover-css.ts`, one unlayered `outline` |

Untouched: the selection outline, the resizer, the sorter's drop line. There were never any spacing
offsets — core defaults `showOffsets` to `false`.

The three plugins that appended toolbar items (`General`, `Box`, `FreePosition`) lost those handlers
and kept their commands. `FreePosition`'s verdict moved out of its closure to `free-position-gate.ts`
so the menus can ask the *same* question rather than keep a second copy of it.

## Partly superseded: there is a handle again

[ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md) puts one back —
a pill on the selection with a move grip and, in Designer mode, a rotate grip. It does **not**
reopen the floating toolbar: the grips are direct-manipulation affordances and carry no actions, so
everything in *The shape* above still holds. Two consequences worth knowing here:

- The move grip is **passive in flow mode**. A drag begun outside the iframe reaches
  `initSorterFromModels`, which takes no start point — the same reason this ADR refused a Move
  button on the indicator. Designer mode's `core:component-drag` does work from a button.
- **A drag now waits to be asked.** A `dragstart` on anything outside the current selection is
  aborted, so an unmeant drag moves nothing — moving something is select-then-drag. `plugins/General` owns that, on the same
  `command:run:before:tlb-move` hook designer mode uses.

See [`editor-user-flow.md`](./editor-user-flow.md) for the whole interaction model and every
shortcut.

## Tests

```bash
pnpm --filter @repo/editor test
pnpm --filter web test:e2e free-position   # the proof designer mode survived losing the handle
```

| File | What it pins |
|---|---|
| `components/ComponentMenu/component-actions.test.ts` | the refusals, against a live editor |
| `components/ComponentMenu/component-menu-actions.test.ts` | the **whole list per surface** — where the three menus would drift |
| `components/Editor/constants/default-options.test.ts` | the switches, including that `customSpots` never gains `select` |
| `plugins/CanvasMenu/resolve-component.test.ts` | the climb, the textnode demotion, the RTE guard, the coordinate scale, and the canary on core's lookup |
| `plugins/CanvasMenu/canvas-menu.test.tsx` | the rendered items (jsdom) |
| `plugins/Layers/layer-manager/layer-menu.test.tsx` | the Layers list, unchanged across the refactor |
| `plugins/Box/box.test.ts` | that selection now writes **no** toolbar |
| `plugins/General/general.test.ts` | the drag gate, ⌘D, and a canary on the `callRun` contract both depend on |
| `plugins/SelectionHandle/rotation.test.ts` | the angle maths, and that rotation writes `rotate` and never `transform` |
