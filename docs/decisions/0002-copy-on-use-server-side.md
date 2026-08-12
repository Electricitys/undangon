# 0002 — Copy-on-use snapshots template data, server-side

- **Status:** Accepted
- **Date:** 2026-08-09
- **Source:** commit `10e07c8` · `apps/api/src/collections/Invitations/endpoints/invitation-from-template.ts`

## Context

When a customer starts an invitation from a template, the template's design has to become theirs.
Two models: a **live link** (the invitation references the template, edits propagate) or a
**snapshot** (the design is copied in, independent thereafter). And once templates are *sold*, a
second question: where does the copy happen — client-side (read the template JSON in the browser,
write it into the invitation) or server-side?

## Decision

Using a template **snapshot-copies** its `data` into the invitation, and that copy happens
**server-side** in `POST /invitations/from-template`. The invitation keeps a `template`
back-reference, but it is **provenance only** (who used what — the join a marketplace needs), never
a live dependency. Content-field definitions and placeholder defaults are copied along with it, so
the page never renders blank.

## Consequences

- Later template edits do **not** propagate — simple and safe, and what a customer expects of "their"
  invitation. If live-updating templates are ever wanted, that is a new, opt-in mechanism, not a
  change here.
- Server-side copy is what makes a template **sellable**: the entitlement is resolved before the
  design is ever read, so a paid design cannot be lifted by a client that simply declines to pay.
  This was the blocking prerequisite for the whole marketplace.
- One residual leak is accepted, not fixed: `GET /templates/public/:slug` still returns `data`
  because the public render needs it. → [RISKS: priced-template-lift](../RISKS.md#priced-template-lift)
