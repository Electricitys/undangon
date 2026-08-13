# 0010 — Sample content is the shipped default

- **Status:** Accepted
- **Date:** 2026-08-13
- **Source:** [`../features/content-fields.md`](../features/content-fields.md#sample-content--one-value-two-jobs) ·
  builds on [0006](./0006-content-fields-reserved-source.md) and [0009](./0009-repeatable-fields-on-grapesjs-collections.md)

## Context

Two complaints, which turned out to be one problem.

A designer could not see their template with real content in it. The only channel for dummy content
was a one-line *Placeholder value* box per field, and its value reached the canvas **only on reload**,
because defaults are seeded once in a `useMemo` at editor mount. Laying out a design against empty
strings is guesswork.

A customer starting from a template got whatever those defaults were, and they were usually thin — so
a fresh invitation looked blank and unusable, which is the opposite of what a template is for.

The same value sits behind both: `field.default` already renders on the designer's canvas (templates
pass `contentValues: null`, and `withContentValues(pd, null)` yields exactly the defaults) **and**
already becomes the customer's starting `contentValues` (`invitation-from-template` calls
`contentFieldDefaults`). Nobody had a decent way to author it.

## Decision

The Content Fields panel gets two modes — **Fields** (declare and order) and **Sample** (fill in) —
and **a sample value is the field's `default`**. One value, two jobs, no new schema key. Making the
template look right while designing is the same act as making a customer's copy start out complete.

The rule that follows, and the one to remember: **in a template, the content record *is* the field
defaults.**

Four choices this settles:

1. **An explicit dual write, not a mirroring effect.** `setSampleValue(name, value)` writes the live
   record (canvas) and then merges `default` into the schema entry (persistence). The obvious
   alternative — one effect diffing record against schema — was implemented and rejected: it wrote on
   mount for every repeater (a repeater's record always holds one blank row while its schema may hold
   no default), and clearing a value never converged (the schema drops empty defaults, so `""` and
   absent alternated forever). A diff has to decide when two values are equal; writing explicitly
   deletes the question.
2. **`withoutContentValues` is unconditional on the project write path.** Previously it was gated on
   `mergesContentValues`, so a template persisted a `content` record that nothing ever read again —
   overwritten at every load, ignored by copy-on-use. A designer editing those cells in the Data
   Sources panel watched their work vanish. Now the stored record is a pure function of the schema, so
   there is nothing to diverge.
3. **Defaults are typed, and coerced on read.** `coerceContentDefault` runs inside
   `readContentFields` — the single gate the canvas, the customer's form and copy-on-use all pass
   through — so templates already stored with a string `"25"` for a Number field are repaired with no
   migration. That mattered more than it sounds: the customer's form types a number field as
   `z.union([z.number(), z.literal("")])`, which rejects `"25"`, so `handleSubmit` never fired and
   **Save silently did nothing**.
4. **One widget set, two bindings.** The field controls were split from their record binding
   (`controls.tsx` + `record-bound.tsx`) so a repeater's cells — which live at
   `record.get('gallery')[i].caption`, unaddressable by `useRecordField` — drive the *same* widgets as
   scalar fields. The rejected alternative was a duck-typed fake `DataRecord` proxying into the array:
   a cast the compiler cannot check, breaking the day a renderer reaches for a method it lacks.

## Consequences

- Sample mode is **template-only**, because the panel is. It can never touch a customer's answers.
- The write seam is a context whose **default value is the plain `updateDataRecord` function**
  (`data-sources/record-writer.tsx`), so `useRecordField` works with no provider and nothing outside
  Sample mode changed.
- **A repeatable field's sample rows are authored here and nowhere else.** The Arrange dialog emits
  column *definitions* only, and must **carry `default` through** — `upsert` replaces the whole schema
  entry, so emitting nothing would destroy the rows the first time someone re-labelled the field. If
  Sample mode ever writes a second key, that trap re-arms.
- **The row editor floors at one row**, because zero rows does not clear the canvas — GrapesJS hides
  the template item with `display:none` and that gets baked into the saved stylesheet
  ([0009](./0009-repeatable-fields-on-grapesjs-collections.md)).
- **A row write must always be a new array.** Backbone's `set` compares with `_.isEqual`, so an
  in-place mutation fires no `change` and the canvas silently goes stale.
- The customer's progress meter now reads "all filled" on first open: `isFilled` tests for a non-empty
  value and cannot tell the designer's dummy text from the customer's own answer. Accepted; the fix, if
  it is ever wanted, is to compare against `default`.
- A careless customer can publish with the designer's placeholder names in place. Inherent to
  pre-filling, which is what makes a fresh invitation look complete. Mitigation is editorial — keep
  sample content obviously fictional, the rule `ROADMAP.md` already sets for AI-seeded templates.
- Unrelated but found here and worth the cross-reference: a bound text value reaches the published
  page **unescaped**. → [RISKS](../RISKS.md#content-values-unescaped)
