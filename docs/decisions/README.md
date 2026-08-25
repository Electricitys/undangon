# Architecture decision records

Load-bearing decisions, one file each, capturing **why** the system is shaped the way it is — so
the next person can change it deliberately rather than by accident.

## What belongs here

A decision belongs in an ADR when reversing it would be expensive or would ripple across the
codebase, **and** its rationale is worth defending in prose. Not every choice — most live fine in
a code comment or a feature doc. The test: *"would someone six months from now try to 'simplify'
this without knowing why it is like this?"* If yes, write the ADR.

An ADR is distinct from the other docs:

- [`../journey.md`](../journey.md) answers *what shipped, when* — chronological.
- **ADRs** answer *why is it this way, and can I change it* — cross-cutting and timeless.
- [`../RISKS.md`](../RISKS.md) answers *what is still wrong or unfinished*.

## Convention

- **Numbered, four digits, never reused.** `0032-...` is next.
- **Immutable once merged.** A decision that changes gets a *new* ADR that supersedes the old one
  (note it in both). You do not rewrite history; you append to it.
- **One decision per file.** Use [`0000-template.md`](./0000-template.md).
- Keep it short. Context, the decision, the consequences (good and bad), and a link to the deep
  dive or commit. If it needs more than a screen, the detail belongs in a feature doc and the ADR
  links to it.

## Records

| # | Decision | Status |
|---|---|---|
| [0001](./0001-everything-is-a-team.md) | Everything is a team (a personal space is a team) | Accepted |
| [0002](./0002-copy-on-use-server-side.md) | Copy-on-use snapshots template data, server-side | Accepted |
| [0003](./0003-one-ledger-manual-billing.md) | One ledger, one provisioning path; billing is manual | Accepted |
| [0004](./0004-plans-individual-vs-team.md) | Plans are typed individual vs team, enforced per space | Accepted |
| [0005](./0005-shared-headless-renderer.md) | One shared headless renderer across all surfaces | Accepted |
| [0006](./0006-content-fields-reserved-source.md) | Content fields hang off one reserved data source | Accepted |
| [0007](./0007-block-fragments-no-html-strings.md) | Block fragments are component objects, never HTML strings | Accepted |
| [0008](./0008-notifications-per-recipient-out-of-transaction.md) | Notifications are per-recipient rows, written outside the caller's transaction | Accepted |
| [0009](./0009-repeatable-fields-on-grapesjs-collections.md) | Repeatable fields ride on GrapesJS data collections | Accepted |
| [0010](./0010-sample-content-is-the-default.md) | Sample content is the shipped default | Accepted |
| [0011](./0011-one-attendance-surface-two-write-paths.md) | One attendance surface, two write paths | Accepted |
| [0012](./0012-runtime-sections-compose-with-repeats.md) | A runtime section composes with a repeat rather than owning one | Accepted |
| [0013](./0013-naive-dates-carry-an-event-offset.md) | A naive content-field date carries the event's own offset | Accepted |
| [0014](./0014-a-repeat-template-item-is-never-unlockable.md) | A repeat's template item is never unlockable, and a plain repeat rides on a reserved source | Accepted |
| [0015](./0015-animation-is-attributes-and-one-stylesheet.md) | Animation is component attributes plus one hand-authored stylesheet | Accepted |
| [0016](./0016-per-item-sales-closed-until-payouts.md) | Per-item sales are closed until payouts exist | Accepted |
| [0017](./0017-a-snap-deck-is-a-self-contained-scroll-port.md) | A snap deck is a self-contained scroll port | Accepted |
| [0018](./0018-the-loading-screen-is-markup-and-the-reveal-is-css.md) | The loading screen is markup and the reveal is CSS | Accepted |
| [0019](./0019-lottie-is-a-curated-asset-and-a-light-player.md) | Lottie is a curated asset and a light player | Accepted |
| [0020](./0020-a-drill-in-is-a-view-lens-not-an-unlock.md) | A drill-in is a view lens, not an unlock | Accepted |
| [0021](./0021-monthly-terms-on-manual-billing.md) | A monthly term is a second plan row, and it does not renew | Accepted |
| [0022](./0022-an-editor-affordance-loses-the-cascade.md) | An editor affordance loses the cascade on purpose | Accepted |
| [0023](./0023-a-design-declares-how-wide-it-wants-to-be.md) | A design declares how wide it wants to be, on the wrapper | Accepted |
| [0024](./0024-the-loading-screen-gets-a-canvas-overlay-preview.md) | The loading screen gets a canvas overlay preview | Accepted |
| [0025](./0025-self-hosted-video-is-allowed-at-a-hard-cap.md) | Self-hosted video is allowed, at a hard 10 MB cap | Accepted |
| [0026](./0026-the-canvas-element-is-the-published-element.md) | The canvas element is the published element, and a source lives in one place | Accepted |
| [0027](./0027-free-drag-is-a-gesture-not-a-component-property.md) | Free drag is a gesture, not a component property | Accepted |
| [0028](./0028-canvas-chrome-is-one-docked-indicator.md) | Canvas chrome is one docked indicator | Accepted |
| [0029](./0029-a-handle-on-the-selection-and-a-drag-that-waits.md) | A handle on the selection, and a drag that waits to be asked | Accepted |
| [0030](./0030-an-authored-unit-wins-over-the-seeded-percentage.md) | An authored unit wins over the seeded percentage | Accepted |
| [0031](./0031-a-style-value-is-free-text-and-the-unit-is-part-of-it.md) | A style value is free text, and the unit is part of it | Accepted |
| [0032](./0032-a-link-is-a-wrapper-and-its-href-is-a-content-field.md) | A link is a wrapper, and its `href` is a content field | Accepted |
| [0033](./0033-a-bound-field-writes-on-two-cadences.md) | A bound field writes on two cadences, and never serialises the project to read one key | Accepted |
| [0034](./0034-a-format-lives-on-the-binding-and-reaches-displayed-text-only.md) | A format lives on the binding, and reaches displayed text only | Accepted |
| [0035](./0035-panel-elements-opt-out-of-the-keymap-gate.md) | Focusable panel elements opt out of the keymap gate; `isInputFocused` is not overridden | Accepted |
| [0036](./0036-a-per-row-value-that-paints-travels-as-a-presentation-attribute.md) | A per-row value that has to *paint* travels as an SVG presentation attribute, never as a style | Superseded by [0038](./0038-a-bound-style-is-an-attribute-the-render-path-hoists.md) |
| [0037](./0037-a-per-row-colour-is-a-prop-a-type-turns-into-a-background.md) | A per-row colour lives in a prop, and a registered type turns it into a `background-color` | Superseded by [0038](./0038-a-bound-style-is-an-attribute-the-render-path-hoists.md) |
| [0038](./0038-a-bound-style-is-an-attribute-the-render-path-hoists.md) | A bound style is an attribute the render path hoists, and the Style panel offers the repeat's columns | Accepted |
| [0039](./0039-deploy-prebuilt-images-behind-a-tunnel-with-one-env-manifest.md) | Deploy prebuilt images behind a tunnel, and declare every environment variable once | Accepted; tunnel + secret-file sections superseded by [0051](./0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md) |
| [0040](./0040-a-resize-is-answered-on-an-event-never-stored-on-the-component.md) | A resize is answered on an event, never stored on the component | Accepted |
| [0041](./0041-a-constraint-is-recovered-from-its-own-declarations.md) | A constraint is recovered from its own declarations, and stores nothing | Accepted |
| [0051](./0051-the-tunnel-moves-to-the-host-and-one-prefixed-env-file-configures-everything.md) | The tunnel moves to the host, and one prefixed `.env` configures everything | Accepted |
