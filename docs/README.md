# Undangon docs

Supplementary docs. The high-level source of truth is [`../PROJECT_BRIEF.md`](../PROJECT_BRIEF.md)
(visual copy: `../PROJECT_BRIEF.html`); AI-assistant guidance is in [`../CLAUDE.md`](../CLAUDE.md).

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
- [features/rsvp-guests.md](./features/rsvp-guests.md) — the guest list, personalised links, RSVP
  and QR check-in at the door.
- [features/guestbook-wishes.md](./features/guestbook-wishes.md) — the public wishes wall: the
  system's first anonymous write with no capability in front of it, and the controls around it.
- [features/ai-template-generator.md](./features/ai-template-generator.md) — stages ① and ② of the
  generator: design tokens and a section plan, the half a model's output can actually be *enforced*
  for. Includes what is verified and what is still an open question.
- [features/editor-spec.md](./features/editor-spec.md) — the contract handed to a model that has to
  emit a valid `ProjectData`: the seven-key envelope, a closed component vocabulary, the three
  invariants that break a published page, and why the prose is hand-written while every enumeration
  is interpolated from the live registries.
- [features/block-locking.md](./features/block-locking.md) — why a block behaves like one thing:
  internals fixed in place but still selectable and editable, one Layers row per block, and the
  two GrapesJS flags that look like they do this and don't.
- [features/digital-gift.md](./features/digital-gift.md) — *kado digital*: bank and e-wallet
  accounts with copy-to-clipboard plus a QRIS image, and why authored N needs no repeater even
  though customer-data N still does.
- [features/ai-template-seeding.md](./features/ai-template-seeding.md) — **a plan, not an
  implementation.** Operator-supplied brief → typed design brief → deterministic composer.
- [features/editor-specification.md](./features/editor-specification.md) — **a plan, not an
  implementation.** Generating `editor-spec.json` from the registries the editor already reads.
  Prerequisite for AI seeding.

## Architecture & operations

- [auth/README.md](./auth/README.md) — authentication & session flow (cookie-first sessions,
  proactive refresh, in-place re-login, SSR-as-user) + prioritized best practices.
- [refactors/editor-render-consistency.md](./refactors/editor-render-consistency.md) — the shared
  headless renderer + per-environment plugin classification that keep the editor, preview, and
  production in sync.
- [compliance/iso-27001-27701-roadmap.md](./compliance/iso-27001-27701-roadmap.md) — the gap
  analysis behind the public security and privacy pages. A control claimed on a public page
  belongs here if it does not yet exist.
