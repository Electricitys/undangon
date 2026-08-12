# 0007 — Block fragments are component objects, never HTML strings

- **Status:** Accepted
- **Date:** 2026-08-09
- **Source:** commit `843b533` · [`../features/block-marketplace.md`](../features/block-marketplace.md)

## Context

GrapesJS accepts a component's `components` as either structured definition objects **or** an HTML
string, which it parses lazily through `DOMParser`. `DOMParser` does not exist in Node. So a block
whose `components` is a string renders fine on the canvas (a browser) and **500s on the published
page** (server render) — but only the moment someone actually places it, because the parse is lazy.
The cover block shipped exactly this way: a guaranteed 500 that no test caught, because no test had
put a cover on a page. Once blocks became a *sellable, user-authored* unit, this stopped being a
rule reviewers could be trusted to remember.

## Decision

A block fragment's `components` **must** be definition objects. The rule is enforced in three
places, not documented as a convention: `assertNoHtmlStrings` (`@repo/editor/blocks`) walks the
whole tree, the save endpoint's zod schema rejects a bare string, and the column's JSON schema types
`components` as an array of objects. The block unit suite round-trips a serialized block through a
**headless** render — the call that actually fails when the rule is broken.

## Consequences

- The failure mode moved from "500 in production, discovered by a customer" to "rejected at save,
  with the offending node named".
- Remaining exposure: the built-in grid/header/button blocks in `packages/editor` still use HTML
  strings (plain markup GrapesJS can also parse). They are the ones to convert next. → [RISKS:
  html-string-components](../RISKS.md#html-string-components)
- Any **new** runtime block must follow the same rule; the enforcement catches it if not.
