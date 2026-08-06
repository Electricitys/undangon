# Undangon docs

Supplementary docs. The high-level source of truth is [`../PROJECT_BRIEF.md`](../PROJECT_BRIEF.md)
(visual copy: `../PROJECT_BRIEF.html`); AI-assistant guidance is in [`../CLAUDE.md`](../CLAUDE.md).

- [auth/README.md](./auth/README.md) — authentication & session flow (cookie-first sessions,
  proactive refresh, in-place re-login, SSR-as-user) + prioritized best practices.
- [features/content-fields.md](./features/content-fields.md) — the designer ↔ customer contract:
  how a designer declares the content a customer must supply, how it binds to the canvas, and the
  GrapesJS internals that make it work (text/image binding rules, real event names, immutable
  identities).
- [refactors/editor-render-consistency.md](./refactors/editor-render-consistency.md) — the shared
  headless renderer + per-environment plugin classification that keep the editor, preview, and
  production in sync.
