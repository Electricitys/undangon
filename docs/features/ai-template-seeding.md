# AI template seeding — filling the catalog before launch

> **Status: PLAN. Not implemented.**
> Written 7 August 2026 against the `overhaul` branch.

---

## The problem

A two-sided marketplace launches empty. Customers arrive at `/catalog`, find nothing worth
starting from, and leave; designers arrive, see no customers, and do not publish. Undangon
needs a stock of good templates **before** the first real user, and hiring designers to
produce them is not viable pre-revenue.

This is a **temporary, pre-production measure**. The goal is a credible starting catalog,
not a permanent content pipeline. Once real designers publish, seeded templates become the
baseline the catalog is measured against, and the ones that nobody starts from get retired.

## The shape of the feature

An operator describes an invitation in three inputs and gets back a publishable template:

| Input | Example | Purpose |
|---|---|---|
| **Look** | "airy, lots of whitespace, thin serif headings, muted sage and cream" | Visual direction — palette, typography, density |
| **Mood** | "calm, understated, modern Javanese wedding" | Tone — copy voice, ornament, cultural register |
| **Description** | "Wedding. Two names, Islamic ceremony at 09:00, reception 11:00, venue in Yogyakarta. Needs RSVP and a gift section." | Structure — which sections exist and which content fields the customer must fill |

Output: a template row with valid project JSON, a category, content field definitions with
sensible placeholder values, and a generated thumbnail — indistinguishable in structure from
one a designer authored, because it goes through the same storage and the same renderer.

---

## Approach: skeleton + AI fills

**Chosen over full JSON generation.** The reasoning matters, so it is recorded here.

Asking a model to emit an entire GrapesJS project JSON from scratch produces more design
variety, but the failure rate is high and the failures are expensive: a structurally invalid
project either fails `TemplateDataSchema` validation, or — worse — validates and then renders
as a broken page, because most of what makes a project *correct* (plugin `environments`,
binding resolver shape, style manager compatibility) is invariant, not schema.

The skeleton approach inverts the split. **Structure is hand-authored and known-good;
taste is generated.**

```
 hand-authored                     AI-generated                     deterministic
┌──────────────────┐          ┌──────────────────────┐          ┌──────────────────┐
│  Layout skeleton │  ──────► │  Design brief        │  ──────► │  Composer        │
│  (GrapesJS JSON, │          │  palette, fonts,     │          │  applies brief   │
│   slots, no      │          │  copy, field defs,   │          │  to skeleton     │
│   styling)       │          │  placeholder values  │          │  → project JSON  │
└──────────────────┘          └──────────────────────┘          └──────────────────┘
                                        ▲                                 │
                                  look / mood /                           ▼
                                  description                    validate → thumbnail
                                        ▲                            → template row
                              editor-specification.json
```

The model never emits GrapesJS JSON. It emits a **design brief** — a small, strongly typed
object — and a deterministic composer turns that into project JSON. This means:

- structural validity is guaranteed by construction, not by retry;
- the brief is inspectable, diffable, and re-runnable when the composer improves;
- a model error degrades to an ugly template, not a broken one;
- token cost is a fraction of emitting full JSON.

The cost is variety: output diversity is bounded by the skeleton library. Accepted — five
good skeletons × varied palettes, type and copy is a better launch catalog than fifty
attempts at generation of which thirty render.

### Skeletons

Hand-authored in the real editor by a human, then exported. Each declares **slots** — named
regions the composer fills. Start with roughly five, covering the categories that matter
most:

- classic vertical wedding (cover → couple → story → event details → gallery → RSVP → gift)
- single-screen minimal (cover → details → RSVP)
- editorial / photo-led
- birthday / celebration
- corporate / formal event

A skeleton is not a design. It is structure with neutral styling, so that two templates built
on the same skeleton with different briefs do not look like the same template twice.

### The design brief

Strongly typed, validated before the composer touches it. Sketch:

```
{
  meta:     { title, category, slug, description }
  palette:  { background, surface, text, muted, accent, onAccent }   // WCAG AA checked
  type:     { headingFamily, bodyFamily, scale, weights }            // from the font catalogue
  sections: [ { slot, heading, body, ornament? } ]                   // copy per slot
  fields:   [ { name, label, control, type, required, placeholder } ] // content fields
}
```

Every value domain in this object comes from
[`editor-spec.json`](./editor-specification.md) — the font families are the ones the service
actually serves, the controls are the ones in `CONTENT_FIELD_CONTROLS`, the style properties
are ones the style manager can display. **The spec is a prerequisite, not a nice-to-have:**
without it the model is guessing at the vocabulary, and guesses are what produce templates
that cannot be edited afterwards.

### The composer

Pure and deterministic — brief + skeleton in, project JSON out. No model call, so it is unit
testable and a bug in it is fixed once for every template ever generated. Responsibilities:

- apply palette and type to the skeleton's style rules;
- fill each slot's copy;
- create the `content` data source with the field definitions and their placeholder values;
- attach binding resolvers on the right traits, observing the text/image constraints in
  [`content-fields.md`](./content-fields.md);
- emit valid top-level project JSON.

---

## Pipeline

1. **Operator input** — look, mood, description, plus category and a skeleton choice
   (or "any").
2. **Brief generation** — one model call with `editor-spec.json` as context. Structured
   output against the brief schema, so a malformed brief is a retry, not a parse.
3. **Brief validation** — schema check; palette contrast checked to WCAG AA (the
   accessibility statement commits to it, and a generated template that fails it is a
   self-inflicted compliance gap); fonts checked against the catalogue; field names checked
   for uniqueness and immutability rules.
4. **Compose** — deterministic, as above.
5. **Validate output** — against `TemplateDataSchema` and against the invariants in the
   editor spec.
6. **Render check** — run the headless renderer (`renderProjectData`) at `production` env and
   confirm it produces non-empty HTML *and* CSS. This catches the class of bug where a
   plugin's `environments` exclude it from the published page.
7. **Thumbnail** — the existing save-time thumbnail path.
8. **Persist as `private`** — never straight to `public`.
9. **Human review** — an operator opens it in the editor, fixes what is off, and publishes.

Step 9 is not optional. Nothing reaches the catalog without a person having looked at it.

## Where it lives

- **Not** in the seed runner. `apps/api/src/seeds/index.ts` runs on every `onInit`; template
  generation is a deliberate, occasional, credential-consuming operation and does not belong
  in a boot path.
- A **Payload endpoint** on the templates collection, restricted to `system-admin`, plus a
  thin operator UI in the panel. This reuses the existing access control and gives the
  human-review step somewhere to live.
- A CLI script for bulk runs during the pre-launch push.

## Model and cost

Use **Claude** via the Anthropic API, with structured output for the brief. Only step 2 costs
tokens; everything else is deterministic code. A brief is small, so seeding a launch catalog
of a few dozen templates is inexpensive — the real cost is the human review time in step 9.

Store the brief alongside the template. When the composer improves, every seeded template can
be recomposed from its brief without another model call.

## Provenance and honesty

Seeded templates must be **labelled as platform templates**, not attributed to a designer who
does not exist. Inventing designer profiles to make the catalog look busy is the kind of thing
that is discovered later and costs more than the empty catalog would have. The
`system-admin`-owned platform space is the right home; the curated platform asset library
already establishes the pattern.

If generated content is ever presented to customers as designer-authored, that is a
misrepresentation. Don't.

## Privacy note

Prompts contain no personal data — look, mood and a description of an event type. Placeholder
values in generated templates must be **obviously fictional** ("Ayu & Bima", not a real
couple's names scraped from anywhere). No customer content is ever sent to a model. If that
changes, it triggers a DPIA under the
[27701 roadmap](../compliance/iso-27001-27701-roadmap.md), section 5.

## Retirement

This is scaffolding. When real designers are publishing, review the seeded catalog: keep what
customers actually start from, retire the rest. The endpoint can stay for internal use;
the pre-launch bulk push should not become a habit.

---

## Prerequisites

1. [`editor-specification.md`](./editor-specification.md) — the generated spec. Blocking.
2. A skeleton library, hand-authored in the editor.
3. The brief schema and the composer.
4. An admin-only endpoint plus the operator UI.
