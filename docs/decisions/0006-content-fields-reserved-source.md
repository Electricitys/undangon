# 0006 — Content fields hang off one reserved data source

- **Status:** Accepted
- **Date:** 2026-08-06
- **Source:** commit `6d9b4db` · [`../features/content-fields.md`](../features/content-fields.md)

## Context

A designer needs to declare *what content a customer must supply*, the customer fills a plain form,
and the values render into the page. The naive shapes each cost something: a dedicated column for
the field schema means a migration and a second thing to copy on use; a bespoke binding syntax
means a new resolver, a new picker, and new round-trip code. GrapesJS already resolves
`{type:"data-variable", path}` references in props, attributes and styles, and watches records for
change — so the engine existed; the question was how to layer the contract on it without inventing
machinery.

## Decision

Everything hangs off **one reserved `content` data source**, so every binding path is deterministic:
`content.values.<fieldName>`. Field **definitions** live as extra keys on that source's `schema`
*inside* the project JSON (GrapesJS persists arbitrary schema keys, and the top-level
`additionalProperties: false` does not reach them), so no new column and copy-on-use carries the
schema for free. Customer **answers** live in `invitations.contentValues`, merged into the record at
read time inside `renderProjectData` and stripped on write — so `data` never holds a divergent copy,
and all four public routes plus the canvas agree by construction. An unresolvable path renders
**empty, never literal**.

## Consequences

- The whole feature reused the existing binding engine and merge point; what was added was UI.
- Two GrapesJS constraints are load-bearing and non-obvious: bound text must clear its children and
  set `editable: false` or the RTE drops the resolver; bound images need `removeAttributes('src')`
  before the prop is set or the constructor clobbers it.
- A field's `name` is immutable after creation, because a rename orphans every binding on the canvas
  — supporting rename means rewriting binding paths across all pages. → [RISKS: field-renaming](../RISKS.md#field-renaming)
- Bindings were scalar-only at the time of this decision; repeatable fields needed a data-collection
  repeater that did not exist yet. That gap was later closed *on top of* this shape rather than by
  changing it — a repeater's rows are an array inside the same single `values` record.
  → [ADR 0009](./0009-repeatable-fields-on-grapesjs-collections.md),
  [RISKS](../RISKS.md#content-fields-scalar)
