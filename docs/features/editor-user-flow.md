# Editor user flow — one spine, and every shortcut in one table

> How a person actually uses the editor, start to finish. Every fact here has a
> home somewhere else and this document **links** rather than restates it — the one
> thing it owns is the shortcut and gesture table, which existed nowhere before.
> If you are about to change how selecting, dragging or arranging works, read this
> for the shape and then read the doc that owns the part you are touching.

## The spine

| Step | What the person does | Owned by |
|---|---|---|
| **Open** | `/templates/editor/[slug]`, `/invitations/editor/[slug]` or `/blocks/editor/[slug]`. The plugin set differs per resource — that is where the designer/customer split reaches inside the editor. | [`architecture.md`](../architecture.md), `apps/web/components/pages/editor/editor-config.tsx` |
| **Find** | Blocks panel to add, Layers panel to navigate, canvas to click. A block shows as **one row**, not forty. | [`block-locking.md`](./block-locking.md) |
| **Select** | Click on the canvas, or a Layers row. The docked indicator above the frame names what is selected and breadcrumbs its ancestors. | [`canvas-chrome.md`](./canvas-chrome.md) |
| **Edit** | Style Manager, Trait Manager, and double-click for text. Inside a block, text stays editable and stylable even while locked. | [`block-locking.md`](./block-locking.md), [`content-fields.md`](./content-fields.md) |
| **Arrange** | Drag to reorder in flow; in **Designer mode** drag freely and rotate. Dragging inside a block moves the block. | [ADR 0027](../decisions/0027-free-drag-is-a-gesture-not-a-component-property.md), [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md) |
| **Restructure** | *Look inside* a block to reorder its internals in the panel; the padlock to unlock them on the canvas too. | [ADR 0020](../decisions/0020-a-drill-in-is-a-view-lens-not-an-unlock.md) |
| **Declare** | On a template, the Content Fields panel declares the form a customer will fill; sample values become the shipped defaults. | [`content-fields.md`](./content-fields.md), [ADR 0010](../decisions/0010-sample-content-is-the-default.md) |
| **Check** | Four viewports, plus *Play animations* and *Live snap* to see motion and snapping as a guest will. | [ADR 0023](../decisions/0023-a-design-declares-how-wide-it-wants-to-be.md), [`animation.md`](./animation.md) |
| **Ship** | Save, then Publish. Both snapshot a thumbnail from the live canvas. | [`architecture.md`](../architecture.md) |

## Selecting, and what a drag acts on

The three rules worth knowing before touching any of it:

1. **Clicking selects the thing you clicked, at any depth.** Nothing promotes a
   selection to its parent — the breadcrumb and *Select parent* are how you go up,
   and both are deliberate gestures. Reaching *into* a block is the point: a
   customer's commonest action is retyping a line inside one.
2. **A drag only moves what is already selected.** Dragging something unselected
   moves nothing — select it, then drag. Before this, a slipped pointer could drag a
   child out of position, because `ComponentView` marks every element draggable and
   selection happens on `click`, i.e. *after* `dragstart`. The gate deliberately does
   not select on your behalf: a drag ends with a click whose target is the common
   ancestor of its start and end, so the browser would overwrite that selection a
   moment later regardless.
3. **A drag inside a block moves the block.** The gate promotes the target to the
   nearest group boundary. Getting at a child needs *Look inside* or the padlock.

Rules 2 and 3 are one listener on `command:run:before:tlb-move` in
`plugins/General/grapesjs-plugin.tsx`, and are [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md).

## Keyboard and gestures

**Almost all of this is GrapesJS' own default set, and it was undocumented until
now.** The bare letters in particular surprise people: they are live whenever the
canvas has focus and nothing is being edited.

| Keys | Does | Registered by |
|---|---|---|
| `⌘Z` / `Ctrl+Z` | Undo | GrapesJS default |
| `⌘⇧Z` / `Ctrl+Shift+Z` | Redo | GrapesJS default |
| `⌘C` / `⌘V` | Copy / paste the selection | GrapesJS default |
| **`⌘D` / `Ctrl+D`** | **Duplicate the selection** — refused on a locked block's internals and on a repeat's template item | `plugins/General` |
| **`Escape`** | Select parent | `plugins/General` |
| `Backspace` / `Delete` | Delete the selection | GrapesJS default |
| `a` | Select parent — the same command as `Escape`; both are bound | GrapesJS default |
| `d` | Select first child | GrapesJS default |
| `w` / `s` | Previous / next sibling | GrapesJS default |
| `F2` or `Enter` | Rename the focused **Layers row** or the indicator's name | `layer-item.tsx`, `canvas-indicator.tsx` |
| `Escape` (renaming) | Cancel the rename | as above |
| `Shift` (while rotating) | Snap to 15° | `plugins/SelectionHandle` |

| Gesture | Does |
|---|---|
| Click | Select |
| Double-click on text | Edit it |
| Double-click a **block's** Layers row | *Look inside* — reorder its internals in the panel |
| Double-click any other row | Rename it |
| Right-click (canvas or row) | The action menu — and it selects first |
| Drag the element | Reorder in flow; move freely in Designer mode. **Only if it is already selected** — dragging something unselected moves nothing |
| Drag the handle's move grip | Move freely — **Designer mode only** |
| Drag the handle's rotate grip | Rotate — **Designer mode only** |

Every keymap is guarded by GrapesJS with `!isEditing() && !Canvas.isInputFocused()`,
so none of them fires while you are typing. `F2`/`Enter` are bound **on the row**
rather than as keymaps, on purpose: a global `Enter` would fire while a designer is
in the Style Manager.

## The traps

- **⚠️ A keymap id must never be one of GrapesJS' own.** `Keymaps.add` starts with
  `pk && this.remove(id)`, and `KeymapsModule.onLoad` installs the default set
  **after** plugins initialise — so registering under a default's id does not extend
  it, the default arrives later and silently removes *yours*. Binding Escape as
  `core:component-exit` (the id GrapesJS uses for its `a` binding) type-checked and
  did nothing; `a` kept working, so it read as "Escape is unsupported" rather than as
  a collision. Both of this repo's keymaps use an `srg:` prefix for that reason.
  The **command** ids are GrapesJS-style on purpose — those are ours.
- **`Esc` used to be a lie.** The action menu advertised it for *Select parent*
  while GrapesJS bound that command to the bare letter `a`. It is bound now; if you
  remove the binding, remove the label with it.
- **A shortcut label is part of the menu's text.** `layer-menu.test.tsx` strips the
  hint by `[data-slot$="menu-shortcut"]` before asserting labels. Do not go back to
  matching glyphs — the old `/F2|Dbl-click|⌫/` silently asserted `"Duplicate⌘D"`
  the first time an action gained a shortcut.
- **Duplicate asks one oracle.** `componentActions().canDuplicate` in
  `components/ComponentMenu/component-actions.ts` is read by the menus *and* the
  keymap. A second copy of "except locked" is how the two would come to disagree.
- **Rotation is the `rotate` property, never `transform`.** See
  [ADR 0029](../decisions/0029-a-handle-on-the-selection-and-a-drag-that-waits.md):
  every animation preset ends at `transform: none` with `fill-mode: both`, so a
  rotation in `transform` is erased forever by any entrance.
- **The handle is passive in flow mode on purpose**, because a drag begun outside
  the iframe reaches a sorter that takes no start point. Making it live there
  reintroduces exactly what [ADR 0028](../decisions/0028-canvas-chrome-is-one-docked-indicator.md)
  refused.

## Where things are

| Concern | Files |
|---|---|
| Selection chrome | `components/Editor/components/Canvas/canvas-indicator.tsx`, `components/Editor/canvas-hover-css.ts` |
| The action vocabulary | `components/ComponentMenu/` |
| Canvas right-click | `plugins/CanvasMenu/` |
| The handle, and rotation | `plugins/SelectionHandle/` |
| The drag gate, ⌘D, Escape | `plugins/General/grapesjs-plugin.tsx` |
| Free positioning | `plugins/FreePosition/`, and its shared verdict in `free-position-gate.ts` |
| Locking and drilling | `blocks/lock.ts`, `plugins/Layers/drill.ts` |

## Tests

```bash
pnpm --filter @repo/editor test
pnpm --filter web test:e2e selection-handle
pnpm --filter web test:e2e free-position
```

## Not built, deliberately

- **Isolation mode.** The breadcrumb is a read, not a mode — see `block-locking.md`.
- **`⌘G` grouping.** `SRG_GROUP_PROP` is ready for it; grouping in flow layout is
  not free the way it is in a drawing tool.
- **A keyboard-operable canvas.** The bare-letter navigation is GrapesJS', not a
  designed answer, and `compliance/iso-27001-27701-roadmap.md` records the gap.
- **Multi-select drag.** `tlb-move` moves the last of a multiple selection and
  ignores the rest, so the handle refuses one outright.
