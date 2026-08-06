# `@repo/editor`

The shared GrapesJS editor — Undangon's core feature. A React provider + plugin layer around
[GrapesJS](https://grapesjs.com/) 0.23, plus the headless renderer that turns a saved project into
the published page.

Consumed by `apps/web` (interactive editor, and server-side rendering of `/i` and `/t`).

## Entry points

| Import | What it is |
|---|---|
| `@repo/editor` | `Editor` component, `useEditor` / `WithEditor`, the `Plugin` type, `pluginsForEnv` |
| `@repo/editor/render` | `renderProjectData` — headless HTML + CSS, used by the public pages |
| `@repo/editor/content-fields` | The designer ↔ customer field contract. Pure, no React, no `grapesjs` — safe to import from a server component |
| `@repo/editor/plugins` | The bundled plugins |
| `@repo/editor/components/*`, `@repo/editor/hooks/*`, `@repo/editor/types/*` | Internals, for the app's own plugins |

## The plugin contract

One shape, three surfaces (`src/types/plugin.ts`):

```ts
type Plugin = {
  name: string;
  label?: string;
  icon?: ReactNode;              // sidebar tab icon — only meaningful with `render`
  render?: () => ReactElement;   // sidebar panel
  renderToCanvas?: () => ReactElement;  // overlay inside the canvas
  plugin?: GjsPlugin;            // raw GrapesJS init: (editor, config) => void
  environments?: PluginEnv[];    // gates ONLY `plugin`; defaults to ["editor"]
};
```

- Sidebar panels are **auto-indexed** from `plugins.filter(p => !!p.render)` — there is no
  registration list to update.
- `environments` gates *where the GrapesJS init runs* (`editor` / `preview` / `production`), via
  `pluginsForEnv`. Editing-only plugins leave it unset; anything that must also emit markup or CSS
  on the published page opts into all three.
- `pluginsForEnv` also requires `plugin` to be truthy, so a **render-only** plugin (like Content
  Fields) can never leak into a headless render.

Bundled: `Blocks`, `Layers`, `DataSources`, `ContentFields`, `CanvasViewport`, `General`.
App-added ones live in `apps/web/components/pages/editor/plugins/` and are registered in
`editor-config.tsx`, which is also where **per-resource** plugin sets are defined (the template
editor gets Content Fields; the invitation editor does not).

## Rendering

`renderProjectData(projectData, { plugins, env, contentValues })` initialises GrapesJS headlessly,
applies only the plugins whose `environments` include `env`, and returns `{ html, css }`. This is
the single render entry point behind every public page, which is what keeps preview and production
from drifting apart. It always emits CSS — an earlier version skipped `getCss()` and published
pages lost every non-inline style.

## Data sources & content fields

Two related systems, one storage format (`projectData.dataSources`):

- **Data Sources** (`src/plugins/DataSources/`) — general-purpose records the designer can create,
  edit and bind to. The record editor renders one input per field, keyed by the field's **control**.
- **Content fields** (`src/content-fields/`, `src/plugins/ContentFields/`) — a reserved `content`
  data source that defines the form a *customer* fills in on their invitation.

Both share one vocabulary: a field declares a **`control`** (how it is edited) and a **`type`** (how
GrapesJS stores it), from `CONTENT_FIELD_CONTROLS`.

Binding a component to either is a `{type:"data-variable", path}` resolver, which GrapesJS core
resolves and watches for you. **The mechanics are subtle and easy to regress** — bound text needs
its children cleared and `editable: false`; bound images need `removeAttributes('src')` first;
`data:change` is not a real event. All of it is written up in
[`docs/features/content-fields.md`](../../docs/features/content-fields.md); read that before
touching the binding code.

## Layout

```
src/
  components/Editor/        provider, layout, sidebar, canvas
    components/StyleManager/   style properties + style data-binding
    components/TraitManager/   component traits + content data-binding
    components/ContentBinding/ the bind-to-data-source picker
  content-fields/           the field contract: types, control registry, merge helpers (+ tests)
  plugins/                  Blocks, Layers, DataSources, ContentFields, CanvasViewport, General
  render/                   renderProjectData
  helper/, hooks/, types/
```

## Development

```bash
pnpm --filter @repo/editor test          # vitest — content-fields unit tests
pnpm --filter @repo/editor check-types
pnpm --filter @repo/editor lint
```

There is no dev server: the package is exercised through `apps/web` (`pnpm dev`).
