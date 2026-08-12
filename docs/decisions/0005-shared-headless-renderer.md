# 0005 — One shared headless renderer across all surfaces

- **Status:** Accepted
- **Date:** 2026-08-04
- **Source:** commit `c5c801c` · [`../refactors/editor-render-consistency.md`](../refactors/editor-render-consistency.md)

## Context

The same GrapesJS project JSON is drawn on four public surfaces (`/i`, `/i/preview`, `/t`,
`/t/preview`) plus the editor canvas. When each surface has its own render path, they drift — and
they did: a published invitation once emitted **no stylesheet at all**, because production ran a
different code path from preview and the editor. "What you edit is what publishes" was not true.

## Decision

One function, `renderProjectData`, turns project JSON into HTML + CSS, applying only the plugins
whose `environments` list includes the target env. One server helper
(`render-public-project.tsx`) sits behind all four public pages. Surfaces differ only by `data-env`
and preview-only options — never by which plugins or CSS are present. Each plugin's `environments`
list is the single declaration of where its behaviour runs.

## Consequences

- Preview/production divergence is structurally hard rather than maintained by hand: a runtime block
  that works in the editor works on the published page because the same plugin ran.
- A plugin author must classify `environments` correctly — an editing-only plugin that forgets to
  opt into `production` silently no-ops on the published page, and vice versa. The `[data-env]`
  attribute is **absent** on the editor canvas, so code defaulting it to `"production"` takes the
  wrong branch there. → [RISKS: html-string-components](../RISKS.md#html-string-components)
- Tailwind utilities a designer types live in the database, which Next's build-time scan never sees,
  so the server must compile the page's own classes at render. → [RISKS: tailwind-compile](../RISKS.md#tailwind-compile)
