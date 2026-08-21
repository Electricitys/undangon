# Fonts — one catalogue, one registry, one grouped picker

How a family gets from Fontsource onto a published invitation, and what the picker does
with 2,083 of them.

## The pipeline

| Stage | Where | What happens |
|---|---|---|
| **Catalogue** | `components/providers/font-source-provider.ts` | the browser fetches `api.fontsource.org/v1/fonts?subsets=latin` — 2,083 families, each with a `category`. Cached by react-query for an hour |
| **Row previews** | `apps/font-source` (:3003) | `GET /font/:family/preview` renders the family's own name to a PNG with `@repo/font-preview-gen`, so the picker shows a font *in itself*. `GET /font/sync-fontsources` warms every one, and takes minutes |
| **Pick** | `fields/field-font-picker.tsx` | writes the CSS stack (`'Poppins', sans-serif`) as the style value, and fires `font:selected` with the Fontsource descriptor |
| **Registry** | `plugins/font-picker/grapesjs-plugin.ts` | records the descriptor, builds an `@font-face` per subset × weight × style against `cdn.jsdelivr.net/fontsource/...`, injects them into the canvas iframe's head, and adds the family to the Style Manager's own dropdown |
| **Persistence** | the same plugin | `project:get` writes the registry to `projectData.fontFamilies`; `project:load` replays it |
| **Publish** | `render/render-project-data.ts` | the plugin patches `editor.getCss`, and the published page calls it — so the `@font-face` rules ride out with the project's CSS |

Two consequences of that last row worth keeping in mind. The font-picker plugin declares
`environments: ["editor", "preview", "production"]`, so **it runs on the server, once per
published request** — which is why the six `console.log`s it used to carry were not merely
untidy. And nothing is preloaded: a guest's browser discovers the font from the stylesheet
and swaps it in (`font-display: swap`), so first paint can show a fallback.

The registry is held in a `WeakMap` keyed by the editor, not at module scope. Two editors
mounted on one page used to share one registry, which would have written one document's
fonts into the other's `fontFamilies`.

`fontFamilies` is a first-class key of `templates.data` (the schema is closed at the top
level — see `Templates/field-data-schema.ts`), so it round-trips. `blocks/serialize.ts`
carries the fonts a saved block actually uses along with it, matching on `fontNames`, which
tolerates the bare `{ name, value }` a project saved before the picker existed still holds.

## The picker

`components/seragam/font-picker/`, on `@repo/ui`'s virtualised combobox. Order, top to bottom:

1. **Used in this template** — every font in this editor's registry, **most recent first**.
   Survives deleting the element that used it, so a family you tried once stays one click away.
   Each row carries its category, because it is the one place a row sits outside its group.
2. **Sans serif · Serif · Display · Handwriting · Monospace · Other**, each header carrying its
   size. Fontsource's `other` and `icons` fold into **Other**, last; an unrecognised category
   sinks there too rather than inventing a one-family group.

`@repo/editor/fonts` holds the whole of that as pure functions — `orderFontOptions`,
`buildFontRows`, `fontCategoryOf` — unit-tested in `font-groups.test.ts`. It lives in the
editor package rather than beside the picker so it runs in the existing vitest suite, and
because `FontFamily`/`fontNames` (the persisted descriptor) already live there.

### Two constraints the design is shaped by

**Base UI's `items` array is the keyboard index space.** Arrow keys walk it in order, and
`aria-activedescendant` is built as `${rootId}-${index}` from it. So display order has to *be*
that order: grouping is applied to the array, not at render time, and a group header is a row
but **never an item** — it carries no index, no id, and `role="presentation"`. What a header
would have said is instead in each option's accessible name (*"Poppins, Sans serif"*), which
is also how the pinned section stays legible to a screen reader.

**The registry is read directly, never through `getProjectData()`.** The persisted copy is
written on `project:get`, and reaching it means serialising the whole project — O(document),
banned from anything interactive ([ADR 0033](../decisions/0033-a-bound-field-writes-on-two-cadences.md)).
`usedFonts(editor)` reads the Map instead, and the panel re-reads it on the plugin's
`font:registry` event.

### Accessibility

- Base UI supplies `role="listbox"`, `role="option"`, `aria-selected` and
  `aria-activedescendant`; the virtual list adds `aria-setsize`/`aria-posinset`, which is the
  honest pair for a list whose rows mostly are not mounted.
- **The wrap-around jump now scrolls.** Base UI scrolls the highlighted option into view itself,
  but only while that option is mounted — inside the overscan window. Stepping one row at a time
  never leaves it, so that always worked; `ArrowUp` from the first option, which wraps to the
  last, landed 2,000 rows away with nothing rendered at all. Wiring
  `useComboboxVirtualizer`'s `onItemHighlighted` is what fixes it, and it needs the row-index
  translation the handle exposes, because the virtualizer counts *rows* and Base UI reports *items*.
- The result count is announced in a polite live region (`data-testid="font-picker-status"`),
  because filtering a virtual list is otherwise silent. It stays **empty when there are no
  results**: `ComboboxEmpty` is already a live region, and two of them saying it at once is worse
  than one.
- The input has an `aria-label` ("Font family"). It had none.

`tests/e2e/font-picker.e2e.spec.ts` covers what only a browser can show: the grouping, the pinned
section surviving a save and reload, the two keyboard cases, and the announcement.

## Not built

- **No category filter chips.** Grouping plus the pinned section plus search covers the reuse
  complaint; a filter row is more UI and more to keep accessible. `ToggleGroup` is there when it
  earns its place.
- **Sticky group headers.** The scroll container is `contain: strict` with absolutely-positioned
  rows, so `position: sticky` cannot work without the pinned-header dance. The pinned section
  answers "where am I" well enough for now.
- **No preload, no subsetting.** Every weight × style × subset a family declares gets an
  `@font-face`, whether the document uses it or not —
  [RISKS](../RISKS.md#font-face-crossproduct).
