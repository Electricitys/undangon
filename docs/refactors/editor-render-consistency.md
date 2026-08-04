# Editor / render consistency

_Landed on `overhaul`. Makes the interactive editor, preview, and production render a project the
same way._

## Why

The editor and the four public render pages each assembled GrapesJS independently, so they drifted:

- Both invitation public pages (`/i`, `/i/preview`) called only `getHtml()` — **no `getCss()`**, so
  published invitations lost every non-inline style. (Real bug, now fixed.)
- Template production ran **zero** plugins; template preview ran only the font plugin. None reused
  the editor's options.
- The cover block (`srg-comp-cover-1`) was registered **nowhere** — dead code — even though the
  pages' `data-env` attributes exist to drive its script.
- The two route editor wrappers had diverged (`mutateAsync` vs `mutate`, visibility mapping in one),
  the two page loaders were near-duplicates, and `onPublish` was a no-op.

## The model

Environments are **deliberately different**, driven by plugin role — not made identical:

- **editor** — editing plugins (Blocks, Layers, DataSources, CanvasViewport, General, AssetManager,
  FontPicker) **plus** runtime plugins.
- **preview / production** — **only** runtime/styling plugins (Fonts, Cover block, future Carousel);
  they differ from each other only by `data-env` and preview-only options (`devicePreviewMode`).

## What changed

1. **Plugin environment classification** — `Plugin` gains `environments?: ("editor" | "preview" |
   "production")[]` (defaults to `["editor"]`), plus a `pluginsForEnv()` selector.
   `packages/editor/src/types/plugin.ts`, `packages/editor/src/helper/plugins-for-env.ts`.
2. **Shared headless renderer** — `renderProjectData(projectData, { plugins, env })` always emits
   CSS and applies only env-matched plugins. Uses `HEADLESS_RENDER_OPTIONS`, the headless-safe
   subset of `DEFAULT_EDITOR_OPTIONS` (excludes `styleManager`, which is what keeps the font plugin
   headless-safe). `packages/editor/src/render/render-project-data.ts`; exported from the package
   root and a server-safe `@repo/editor/render` subpath.
3. **One plugin registry** — `UNDANGON_EDITOR_PLUGINS` (editor) spreads a server-safe
   `UNDANGON_RUNTIME_PLUGINS` (fonts + cover block), so "what runs at render time" is declared once.
   The dead cover block is wrapped as `PluginCoverBlock` (all three envs).
   `apps/web/components/pages/editor/{editor-config.tsx, runtime-plugins.ts}`.
4. **Unified interactive editor** — `ResourceEditor` (config keyed by a serializable `resource`
   string so a server component can mount it) + a shared `EditorPage` server loader replace the two
   route wrappers and two page loaders. Consistent `mutateAsync`, wired `onPublish`, fixed the
   invitation Preview route (was pointing at `/t/`).
   `apps/web/components/pages/editor/{resource-editor.tsx, editor-page.tsx, editor.tsx}`.
5. **Unified public render** — `renderPublicProject({ resource, slug, env })` sits behind all four
   pages (`/i`, `/i/preview`, `/t`, `/t/preview`), giving consistent `data-env`, plugin set, and CSS
   emission. `apps/web/components/pages/public/render-public-project.tsx`.

## RSC boundary note

The public render path is a **server** component, so it must not import the client editor tree. It
imports `renderProjectData` from the server-safe `@repo/editor/render` subpath and the runtime
plugins from `runtime-plugins.ts` (kept free of React hooks / `"use client"`), never the full
`UNDANGON_EDITOR_PLUGINS` registry.

## Follow-ups (not done)

- **Tailwind runtime parity on public pages** — public output omits the editor's Tailwind CDN, so
  utility-class fidelity isn't guaranteed. Inject `@tailwindcss/browser` + `editor-style.css`, or
  precompile invitation CSS at publish time.
- **DataSources at render** — currently editor-only. If data-bound text/image doesn't resolve in
  preview/production, add `preview`/`production` to its `environments`.

## Verify

`turbo build --filter=web --filter=@repo/editor`; then publish an invitation with a cover block + a
custom font and confirm `/i/[slug]` (and `/preview`) emit a `<style>` block, render `@font-face`,
and run the cover script with the right `data-env`. Repeat for `/t`.
