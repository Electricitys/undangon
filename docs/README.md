# Undangon docs

[`../PROJECT_BRIEF.md`](../PROJECT_BRIEF.md) is the map (visual dashboard: `../PROJECT_BRIEF.html`);
AI-assistant guidance is in [`../CLAUDE.md`](../CLAUDE.md). This index routes the rest.

## Project state & direction

- [STATUS.md](./STATUS.md) — the live built-vs-planned matrix, test counts, and current focus.
- [ROADMAP.md](./ROADMAP.md) — forward-only: what is **not** built yet, ordered Now / Next / Later.
- [journey.md](./journey.md) — the milestone log: what shipped, when, and the headline of each.
- [RISKS.md](./RISKS.md) — the pre-scaling register: gaps and traps, the `keys` access gap at the top.
- [decisions/](./decisions/) — architecture decision records (ADRs): **why** a load-bearing choice
  is the way it is. Immutable, numbered.

## Reference & operations

- [architecture.md](./architecture.md) — the deep wiring (editor internals, subsystems) and the
  Key Files map.
- [ops/](./ops/) — runbooks: the [deploy tutorial](./ops/deploy-tutorial.md) (start here),
  [deployment](./ops/deployment.md),
  [backups & restore](./ops/backups.md), [troubleshooting](./ops/troubleshooting.md),
  [migrations](./ops/migrations.md), the [pre-deploy checklist](./ops/deploy-checklist.md).

## Business

- [business/monetization.md](./business/monetization.md) — **the source of truth for money.**
  The four revenue streams, the actors, the three state machines (`orders.status`,
  `subscriptions.status`, `listing.status`), the end-to-end flows, the invariants table naming
  where each is enforced, the minor-units arithmetic, and an explicit list of what is
  deliberately not built.

## Features

- [features/content-fields.md](./features/content-fields.md) — the designer ↔ customer contract:
  how a designer declares the content a customer must supply, how it binds to the canvas, and the
  GrapesJS internals that make it work (text/image binding rules, real event names, immutable
  identities).
- [features/block-marketplace.md](./features/block-marketplace.md) — blocks and block packs: the
  fragment format and its two load-bearing invariants (no HTML strings; namespaced, collision-free
  CSS), who may save versus sell, the two locked doors that keep a paid block paid, and why a pack
  licence is resolved live rather than fanned out.
- [features/notifications.md](./features/notifications.md) — in-app notifications end to end, and
  the deliberately non-functional email channel: what is wired, what is not, and the two designs
  that were built and thrown away.
- [features/rsvp-guests.md](./features/rsvp-guests.md) — the guest list, personalised links, RSVP
  and QR check-in at the door.
- [features/guestbook-wishes.md](./features/guestbook-wishes.md) — the public wishes wall: the
  system's first anonymous write with no capability in front of it, and the controls around it.
- [features/ai-template-generator.md](./features/ai-template-generator.md) — all four generator
  stages (design tokens → section plan → per-section markup → assembly + gauntlet), the two model
  transports (API key or the `claude` CLI), and how persistence enforces the provenance rules.
- [features/editor-spec.md](./features/editor-spec.md) — the contract handed to a model that has to
  emit a valid `ProjectData`: the seven-key envelope, a closed component vocabulary, the three
  invariants that break a published page, and why the prose is hand-written while every enumeration
  is interpolated from the live registries.
- [features/editor-user-flow.md](./features/editor-user-flow.md) — how a person uses the editor
  start to finish, as a spine that links to the doc owning each part; and the one thing it owns
  outright, the complete keyboard and gesture table — including GrapesJS' own bare-letter defaults,
  which were undocumented and surprise everyone.
- [features/fonts.md](./features/fonts.md) — how a family gets from the Fontsource API onto a
  published page: the catalogue, the preview service, the per-editor registry, the `@font-face`
  rules that ride out with `getCss`, and the grouped picker that pins what a template already uses.
- [features/canvas-chrome.md](./features/canvas-chrome.md) — what the editor draws around a
  component and where a component's actions live: one docked indicator above the frame, one
  right-click menu on the canvas, and the single action vocabulary four surfaces render — plus the
  four traps (a remounting overlay, an async RTE flag, a canvas that is never 1:1, and core's own
  element→component lookup).
- [features/block-locking.md](./features/block-locking.md) — why a block behaves like one thing:
  internals fixed in place but still selectable and editable, one Layers row per block *until you
  drill into it*, why the drill writes nothing to the model, and the two GrapesJS flags that look
  like they do this and don't.
- [features/digital-gift.md](./features/digital-gift.md) — *kado digital*: bank and e-wallet
  accounts with copy-to-clipboard plus a QRIS image, and why authored N needs no repeater even
  though customer-data N still does.
- [features/invitation-sections.md](./features/invitation-sections.md) — countdown, agenda,
  gallery, location and share: the rule that picked exactly those five (*can markup express
  this?*), why the presentational roles ship as seeded fragments instead, and the binding that
  saves itself as a literal if a node declares its classes the usual way.
- [features/animation.md](./features/animation.md) — entrance, loop and exit motion: the preset
  vocabulary, the cover gate, and the one rule the whole design turns on — nothing is hidden by
  static CSS, so a page whose script never runs still renders complete.
- [features/lottie.md](./features/lottie.md) — the Animation block: a curated Lottie, a player with
  no expression evaluator, and the still poster that is the whole rendering when the player never
  arrives.
- [features/ai-template-seeding.md](./features/ai-template-seeding.md) — **a plan, not an
  implementation.** Operator-supplied brief → typed design brief → deterministic composer.
- [features/editor-specification.md](./features/editor-specification.md) — **a plan, not an
  implementation.** Generating `editor-spec.json` from the registries the editor already reads.
  Prerequisite for AI seeding.
- [features/editor-layout-model.md](./features/editor-layout-model.md) — **a plan, not an
  implementation.** Figma/Wix-class free movement, resize, per-axis constraints, and a second
  style-panel arrangement — with the inventory of what already exists and the questions that must be
  measured first.
- [features/editor-layout-model-build.md](./features/editor-layout-model-build.md) — **a plan, not
  an implementation.** The component-by-component build breakdown for the above: every file to create
  or change, each module's contract, the overlay/gesture rules, and five phases.

## Subsystem deep-dives

- [auth/README.md](./auth/README.md) — authentication & session flow (cookie-first sessions,
  proactive refresh, in-place re-login, SSR-as-user) + prioritized best practices.
- [refactors/editor-render-consistency.md](./refactors/editor-render-consistency.md) — the shared
  headless renderer + per-environment plugin classification that keep the editor, preview, and
  production in sync.
- [compliance/iso-27001-27701-roadmap.md](./compliance/iso-27001-27701-roadmap.md) — the gap
  analysis behind the public security and privacy pages. A control claimed on a public page
  belongs here if it does not yet exist.
