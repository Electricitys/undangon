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
| **Link** | *Wrap in link* on anything, from the action menu. Its `href` can be bound to a content field, so a customer changes where it points without the editor. | [ADR 0032](../decisions/0032-a-link-is-a-wrapper-and-its-href-is-a-content-field.md) |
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
| **`←` `→` `↑` `↓`** | **Nudge the selected free element 1px**, constraint-preserving — a right-docked element nudges its `right`. Refused on static elements (no auto-free from a keypress), multi-selects and the fluid viewport; a centred axis is immovable, as it is for the drag ([ADR 0045](../decisions/0045-designer-mode-is-the-default-and-a-gesture-converts-what-it-needs.md)) | `plugins/FreePosition` |
| **`Shift+←/→/↑/↓`** | The same nudge, ×10 — `stepFor`'s big-nudge multiplier, so Shift means one thing in a field and on the canvas | `plugins/FreePosition` |
| `Backspace` / `Delete` | Delete the selection | GrapesJS default |
| ~~`a` / `d` / `w` / `s`~~ | **Unbound.** GrapesJS binds these to select parent / first child / previous / next sibling with no modifier. `Canvas.isInputFocused()` was measured returning `false` after both a canvas click and a panel click, so they were live in ordinary use — a stray keystroke moved the selection with nothing on screen to explain it. `plugins/General` removes them **on `load`**, because `KeymapsModule.onLoad` installs the defaults *after* plugins initialise | removed |
| `F2` or `Enter` | Rename the focused **Layers row** or the indicator's name | `layer-item.tsx`, `canvas-indicator.tsx` |
| `Escape` (renaming) | Cancel the rename | as above |
| Everything above, **from a selected Layers row** | Works. A focused row used to silence every keymap: GrapesJS gates them on `Canvas.isInputFocused()`, which exempts buttons but not a `<div tabindex>` — so clicking a row's label killed Delete and ⌘D while clicking its gutter (focus stays on `<body>`) did not. The row now opts out via `data-keymap-transparent`, **only while it is the selection**, since the shortcuts act on the selection and not on the focused row ([ADR 0035](../decisions/0035-panel-elements-opt-out-of-the-keymap-gate.md)) | `hotkeys.ts`, `layer-item.tsx` |
| Everything above, **while renaming** | Dead, deliberately. The name box is a real `<input>` and the gate tests the focused element itself, so Backspace edits the name instead of deleting the component | as above |
| ← / → **on the panel edge** | Resize the left panel by 16px. `Home`/`End` jump to the limits (240–560px). The edge is a focusable `role="separator"`; the canvas resizer has no keyboard path, this one does | `Layout/sidebar-resizer.tsx` |
| `Tab` **in the Layers tree** | Steps through each row and its rename / lock / visibility buttons — those three were mouse-only `<div>`s until [ADR 0035]. ⚠️ The expand caret still is: the tree cannot be *expanded* from the keyboard → [RISKS](../RISKS.md#layer-gutter-dead-zone) | `layer-item.tsx` |
| `Shift` (while rotating) | Snap to 15° | `plugins/SelectionHandle` |
| ↑ / ↓ **in a style field** | Step the value; **Shift** ×10, **Alt** ÷10 | `StyleManager/fields/field-value.tsx` |
| `Enter` / blur **in a style field** | Commit | as above |
| `Escape` **in a style field** | Revert to the value before editing | as above |
| ↑ / ↓ **in the font picker** | Move through the list. It scrolls with you, including the wrap from the first option round to the last | `ui/combobox-virtualized.tsx` |
| Type **in the font picker** | Filters 2,000 families; the result count is announced. Group headings are never focusable | [`fonts.md`](./fonts.md) |

| Gesture | Does |
|---|---|
| Click | Select |
| Double-click on text | Edit it |
| Double-click a **block's** Layers row | *Look inside* — reorder its internals in the panel |
| Double-click any other row | Rename it |
| Right-click (canvas or row) | The action menu — and it selects first |
| *Wrap in link* / *Turn into link* in that menu | Gives the selection a link. A `<button>` (or any interactive element) **becomes** an anchor; everything else gets one **around** it |
| Drag the element | Reorder in flow; move freely in Designer mode. **Only if it is already selected** — dragging something unselected moves nothing |
| Drag the handle's move grip | Move freely — **Designer mode only** |
| Drag the handle's rotate grip | Rotate — **Designer mode only** |
| Drag the left panel's edge | Resize it, 240–560px. The width is remembered per browser and applies to whichever panel the rail has open; collapsing the rail still closes it completely |
| Scroll the Layers tree sideways | A deep row keeps its full name rather than being clipped — the one panel in the editor with a horizontal scrollbar |
| Drag a style field's glyph | Scrub the value. Step comes from the unit — 1 for `px`/`%`, 0.1 for `rem`, 0.01 for a 0–1 range |
| Scroll over a **focused** style field | Same as ↑/↓. Deliberately focus-only: on hover it would hijack the panel's scrolling |
| Type `100/2` or `48+8` in a style field | Evaluated on commit |
| Type `+8` / `-4` in a style field | Adjusts the current value instead of replacing it |
| Empty a style field | Clears the property **at the breakpoint you are on**. A value from a wider breakpoint then shows as dimmed placeholder |
| Type in a **content field** (Sample tab, or a repeater cell) | The canvas follows as you type. The value becomes the field's shipped `default` on **blur or Enter** — see the trap below |
| `Escape` in a content field | Nothing. Deliberately not a revert: the value is already on the canvas, so undo is the way back |
| Pick a font | Registers it for the whole template, so it moves to **Used in this template** at the top of the picker — newest first — while the rest stay grouped by category ([`fonts.md`](./fonts.md)) |
| Bind a **style** | Any colour property in the Style panel has a bind button — `color`, `background-color`, and the colour parts of border, shadow and background. Inside a repeat it also offers *This repeat → column*, so one binding paints each row its own value ([ADR 0038]). ⚠️ A repeat-bound style applies at every breakpoint and carries no `:hover`, and the designer can no longer override that property on the element |
| Bind a **date** field to text | A *Format…* row appears under the binding. Every preset previews the real value; **Custom…** takes a dayjs pattern (`DD`, `dddd, D MMMM YYYY`, `[pukul] HH.mm`) |

Every keymap is guarded by GrapesJS with `!isEditing() && !Canvas.isInputFocused()`,
so none of them fires while you are typing. `F2`/`Enter` are bound **on the row**
rather than as keymaps, on purpose: a global `Enter` would fire while a designer is
in the Style Manager.

## The traps

- **⚠️ A style field's text is only what is set *here*.** An inherited value is the
  placeholder, dimmed. That distinction is the whole fix for a bug where clearing a
  value appeared to do nothing: GrapesJS refills the property from a wider
  breakpoint, and a field that cannot tell own from inherited shows it as text.
  [ADR 0031].
- **⚠️ A keyword a property does not list cannot be typed into its field** — it
  would be coerced to `''`, which deletes the declaration. The lists live in
  `constants/default-undangon-style-manager-config.ts` and widening them is a
  deliberate act. See `RISKS.md` (`#fixed-values-deletion`).
- **⚠️ Ctrl/⌘+D is refused to the browser separately from the shortcut.** `Keymaps.add`
  puts its `preventDefault` *inside* the focus gate and in a bubble-phase listener,
  so any focus state the gate treats as "typing" skips the prevent too and Chrome
  bookmarks the editor. `plugins/General` claims that one combo in the **capture**
  phase, on the top document and on each canvas frame, gated only on real text
  entry. The list is one entry long on purpose — swallowing ⌘T or ⌘R would be a
  worse bug.
- **⚠️ `Canvas.isInputFocused()` is not "is the user typing".** It is
  `!['body', ...notTextable].some((s) => focused.matches(s))`, and `notTextable`
  defaults to `['button', 'a', 'input[type=checkbox]', 'input[type=radio]']`. So a
  focused `<button>` *is* exempt — but a `<div tabindex>`, a `[role=menuitem]` or a
  Layers row is not, and in those states every keymap goes quiet. Measured: it
  returns `false` after load, after a canvas click and after a panel-button click.
  Worth re-measuring before blaming it for a dead shortcut.
- **⚠️ `Keymaps.remove` has the same ordering trap as `Keymaps.add`.** The defaults
  arrive in `onLoad`, *after* plugins — so removing during plugin init removes
  nothing and the binding comes back. Do it on `editor.on("load")`.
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
- **⚠️ A content field writes twice, at two speeds.** The canvas update and the
  durable write are separate channels, and only the cheap one runs while you type —
  [ADR 0033](../decisions/0033-a-bound-field-writes-on-two-cadences.md). The
  consequence that bites: after the live write **the record already holds your
  value while the `default` is still unwritten**, so any "did this change?" check
  measured against the record says no and the durable half never runs. Track
  dirtiness against the last *committed* value. `RISKS.md`
  (`#live-write-hides-dirtiness`).
- **⚠️ Never call `editor.getProjectData()` from an event listener.** It serialises
  every component and every style rule — 63 ms on a real template — and it reads
  like a getter. Three listeners were doing it to fetch one schema key, which was
  the whole of the Sample-mode lag. `RISKS.md` (`#getprojectdata-is-o-document`).
- **A control that renders a text input must spread `onBlur`/`onKeyDown`**
  (`fields/controls.tsx`), or it opts itself out of commit-on-blur and its edits
  land only on the idle timer. Nothing enforces it.
- **⚠️ A date format reaches displayed text only, and that is deliberate.** The same
  `eventDate` is bound into `data-target-at` by the countdown and parsed with
  `naiveToEpoch`; formatting it would break every countdown and calendar link
  while the visible date looked perfect. `plugins/ValueFormat` extends the `text`
  type and cannot reach an attribute — [ADR 0034], `RISKS.md`
  (`#format-on-script-attribute`).
- **⚠️ Formatting a date needs no timezone.** `datetime/format-naive.ts` parses
  digits and prints digits; [ADR 0013]'s `utcOffset` belongs to `naiveToEpoch`,
  which answers *when is this*. Threading it into the formatter prints the wrong
  **day** either side of midnight.
- **⚠️ A published `href` is sanitised in exactly one function**, the `link` type's
  `getAttrToHTML` — which means `plugins/Link` **must** stay in
  `UNDANGON_RUNTIME_PLUGINS`. Editor-only would clean the canvas and publish the raw
  value. See [ADR 0032](../decisions/0032-a-link-is-a-wrapper-and-its-href-is-a-content-field.md)
  and `RISKS.md` (`#href-allowlist`).
- **An `<a>` may not contain interactive content**, which is why *Wrap in link* has two
  behaviours rather than one. Browsers parse `<a><button>` silently, so nothing would
  have told you.
- **⚠️ Removing a component destroys its `#id` CSS rules**, and `toJSON()` is a
  *shallow* clone whose `components` is the live collection. Any remove-and-rebuild has
  to deep-clone the definition and snapshot the rules — both learned from the link
  conversion. `RISKS.md` (`#tojson-is-shallow`, `#remove-destroys-id-rules`). Re-parent
  instead, the way `plugins/Box` does, whenever you can.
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
| The drag gate, ⌘D, Escape | `plugins/General/grapesjs-plugin.tsx`, with the focus and combo rules in `plugins/General/hotkeys.ts` |
| Style values, and their gestures | `StyleManager/fields/field-value.tsx`, `StyleManager/value-input.ts` (the pure half), `StyleManager/property-glyphs.ts` |
| Which values a property accepts | `constants/default-undangon-style-manager-config.ts` — the `units`/`fixedValues` per property, which [ADR 0031](../decisions/0031-a-style-value-is-free-text-and-the-unit-is-part-of-it.md) makes a product decision |
| Links, and the `href` sanitiser | `plugins/Link/` — `link.ts` is the pure half (`safeHref`, `isInteractiveTag`) |
| Date display, and its picker | `datetime/format-naive.ts` (pure), `plugins/ValueFormat/` (the two `text` seams), `StyleManager/fields/field-data-bound.tsx` (the UI) |
| Date **arithmetic** — a countdown, a calendar entry | `datetime/naive-datetime.ts`. Different question, and it is the one that needs `utcOffset` |
| Bindable traits | `components/Editor/components/ContentBinding/use-content-binding.ts` — `BindableTrait` is the whole vocabulary: `content`, `src`, `href`, `collection` |
| Content-field write cadence | `plugins/DataSources/data-source-manager/fields/` — `use-write-cadence.ts` (the timers), `commit-cadence.ts` (which controls stream and which settle), `use-record-field.ts` (record binding), and `ContentFields/sample-control.tsx` for repeater cells |
| Reading the designer's fields | `content-fields/index.ts` — `editorContentFields(editor)` on any editor event, `readContentFields(projectData)` on the render path only |
| Free positioning | `plugins/FreePosition/`, and its shared verdict in `free-position-gate.ts` |
| Locking and drilling | `blocks/lock.ts`, `plugins/Layers/drill.ts` |

## Tests

```bash
pnpm --filter @repo/editor test
pnpm --filter web test:e2e selection-handle
pnpm --filter web test:e2e free-position
```

| File | What it pins |
|---|---|
| `StyleManager/value-input.test.ts` | the parsing, the expression evaluator's refusals, the unit-derived step |
| `StyleManager/fields/field-value.test.tsx` | the field as a designer meets it — **jsdom, and that is required**: `PropertyNumber.parseValue` reaches through `this.input`, which only exists when there is a window, so a headless editor cannot parse a value and the clear bug is invisible to it |
| `plugins/FreePosition/free-position.test.ts` | `parseLength`, `dragUnitFor`, and `dropStyleFor` in both units |
| `apps/web/tests/e2e/free-position.e2e.spec.ts` | that a px-authored element keeps px across a real drag — asserted on the canvas stylesheet, since computed style cannot tell `%` from the px it resolves to |

## Not built, deliberately

- **Isolation mode.** The breadcrumb is a read, not a mode — see `block-locking.md`.
- **`⌘G` grouping.** `SRG_GROUP_PROP` is ready for it; grouping in flow layout is
  not free the way it is in a drawing tool.
- **A keyboard-operable canvas.** The bare-letter navigation is GrapesJS', not a
  designed answer, and `compliance/iso-27001-27701-roadmap.md` records the gap.
- **Multi-select drag.** `tlb-move` moves the last of a multiple selection and
  ignores the rest, so the handle refuses one outright.
