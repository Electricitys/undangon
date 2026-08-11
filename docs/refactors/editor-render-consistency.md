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

## Tailwind runtime parity — **done**, and it was worse than this doc said

This was listed as a follow-up ("utility-class fidelity isn't guaranteed"). That undersold it. The
canvas loads the Tailwind **browser JIT**, so *any* utility class compiles there. The published
page had only what Next compiled by scanning **source files** — and a class a designer typed lives
in the database, which nothing scans. The four runtime blocks survived purely because their classes
are hard-coded in `apps/web` source. Everything else published unstyled, and only after the
customer hit publish. `@source inline("size-full")` in `globals.css` was somebody hitting this and
patching one class by hand.

Fixed by compiling on the server instead:
`apps/web/components/pages/public/tailwind-runtime.ts` extracts every class token from the rendered
HTML and runs `@tailwindcss/node`'s `compile().build()` over it, emitting ~1 KB of exactly the
utilities the page uses. `renderPublicProject` prepends that to `getCss()` output.

Three decisions worth keeping:

- **Server-compiled, not the browser JIT.** Shipping `@tailwindcss/browser` would have reached
  parity in ten lines and put a CSS compiler plus a CDN request in front of a wedding invitation
  opened on mobile data — with a guaranteed flash of unstyled content, full-screen whenever a cover
  block is present.
- **Utilities only** (`@reference "tailwindcss"; @import "tailwindcss/utilities.css"`). The page
  already carries the app's theme and preflight; the full import was 5× the bytes to say it twice.
  Generated rules inline their own fallbacks, so the stylesheet stands alone anyway.
- **Utilities emit before the project's own CSS**, and land in `@layer utilities` while project
  rules are unlayered — so an explicit Style Manager edit always beats a utility class.

**The trap that cost an hour:** `@tailwindcss/node` reaches native `.node` bindings through
`lightningcss` via a computed `require()`. Turbopack cannot trace that, and the failure is not a
build error — it is a **500 on every published invitation**, because the module sits in the import
graph of `app/(public)/i/[slug]/page.tsx`. `serverExternalPackages` in `next.config.js` is what
keeps it a plain Node require. Anything else pulled into that graph needs the same treatment.

Guarded by `apps/web/tests/e2e/tailwind-parity.e2e.spec.ts`, whose fixture is styled entirely with
classes that appear nowhere in the repo (`tracking-[0.47em]`, `bg-[#a3b18a]`, `rotate-[7deg]`). If
one of them is ever hard-coded into a component, the test keeps passing and stops proving anything.

## Follow-ups (not done)

- **DataSources at render** — currently editor-only. If data-bound text/image doesn't resolve in
  preview/production, add `preview`/`production` to its `environments`.
- **Compile cost is per render, not per publish.** `build()` is ~0 ms warm and `compile()` ~27 ms
  once per process, so this is cheap today. If invitation traffic ever makes it not, the answer is
  to cache the compiled CSS on the row at publish time — not to move it back to the browser.

## Verify

`turbo build --filter=web --filter=@repo/editor`; then publish an invitation with a cover block + a
custom font and confirm `/i/[slug]` (and `/preview`) emit a `<style>` block, render `@font-face`,
and run the cover script with the right `data-env`. Repeat for `/t`.
