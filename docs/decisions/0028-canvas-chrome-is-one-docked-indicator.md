# 0028 — Canvas chrome is one docked indicator

- **Status:** Accepted
- **Date:** 2026-08-21
- **Source:** deep dive [`../features/canvas-chrome.md`](../features/canvas-chrome.md)

## Context

GrapesJS draws its editor chrome next to the thing it is about: a name badge beside whatever you
hover, a toolbar of up to eight buttons above whatever you select. On this product's canvas that is
a poor fit. The frame is a 375 px phone, so the toolbar is routinely wider than the element it
decorates and covers the element above it; and because it follows the selection, the buttons are
somewhere new after every click.

The fix everyone reaches for is an overlay: composite chrome above the frame from measured rects,
the way Figma, Framer and Wix do. This repo has already refused that twice —
[ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md) ("it means per-node rect tracking and
scroll synchronisation for every empty box on a long invitation") and
[ADR 0027](./0027-free-drag-is-a-gesture-not-a-component-property.md), which rejected it again in
the same words. Both refusals are about *per-node* chrome and the tracking it needs.

The selected component is not per-node. There is one of it, and what a designer needs to know about
it — what it is, where it sits, what can be done to it — does not have to be drawn *at* it.

## Decision

**The editor draws no per-element canvas chrome.** GrapesJS' hover badge and floating selection
toolbar are switched off (`customSpots: { hover: true }`, `showToolbar: false`), and what they
carried moves to two fixed places: a **docked indicator above the frame** for identity, ancestry and
actions, and a **right-click menu** on the canvas for the same actions under the cursor.

Chrome that cannot be placed without measuring the design belongs outside the frame in a fixed slot,
or does not ship.

## Consequences

**What it makes easy.** The indicator needs no rect measurement, no scroll synchronisation and no
DOM inside the frame — so it does not reopen what 0022 and 0027 rejected, and it cannot leak into a
saved thumbnail ([`{#affordance-in-thumbnails}`](../RISKS.md#affordance-in-thumbnails)). It can never
cover the design. It never moves. Availability is asked when a menu opens rather than cached on the
component, which retires a whole class of stale-affordance bug: the three plugins that used to
append and remove toolbar items on every selection now write nothing at all.

**What it costs.** Distance. The actions for an element at the bottom of a long invitation are a bar
away, and a floating toolbar was Fitts-optimal in a way a docked bar is not. That trade is only
acceptable because the right-click menu is the near surface and carries the same vocabulary — a
docked bar *without* it would be a worse editor than the toolbar it replaced.

**What it removes.** The move handle. Nothing replaces it and nothing needs to: `ComponentView`
binds `dragstart` on every element it stamps `draggable="true"`, so components are dragged directly,
which designer mode already implied by giving free elements `cursor: move`. Do **not** add a Move
button to the indicator — `tlb-move` without a `dragstart` event falls through to
`initSorterFromModels`, a pointer-following sorter started from a button outside the iframe.

**The trap this creates.** `customSpots` looks like the switch for all of it, and it is not.
`{ select: true }` additionally stops `gjs-selected` being applied *inside the frame*, and two
first-party sheets are keyed on that class — designer mode's dashed refusal outline and its
`::after` refusal label, and EmptyState's "Drop into …" label. Both would go dark silently, with no
error and nothing missing from the DOM to explain it. `constants/default-options.test.ts` asserts
the key is absent for exactly this reason.

**Alternatives rejected.** A floating pill pinned over the frame's top edge — closer to the literal
request, but it needs the frame's rect on every resize, zoom and viewport change, and the temptation
to draw the selection outline from the same measurements is one commit away. Hiding `.gjs-badge`
with a CSS rule instead of the config switch — one line, but the GrapesJS stylesheet is loaded from
an unpinned CDN URL, so it is a bet against a stranger's release.

**This does not supersede 0022 or 0027.** It narrows them in the useful direction: they rejected
*measured-rect* chrome, and this states the positive form of the same rule.
