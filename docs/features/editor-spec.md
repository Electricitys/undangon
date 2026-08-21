# The editor spec — what a machine may emit

> The contract handed to a model that has to produce a valid `ProjectData`. Also
> the answer to "why isn't this a Markdown file", which is the part most likely
> to be undone by whoever reads this next.

## What it is

`ProjectData` is the GrapesJS project JSON an invitation is stored as — pages,
styles, fonts, data sources. The editor loads it; a headless renderer publishes
it. Anything that produces one without a human in the editor needs to know what
the editor accepts, and until now that knowledge lived in six places: the plugin
registry, the block definitions, the trait definitions, the content-field control
registry, `TemplateDataSchema`, and the font service.

The spec is that knowledge in one artifact, written to be **read by a model**.

## Where it lives, and why it isn't a `.md`

`packages/editor/src/spec/editor-spec.ts`, as an exported template literal.

It is a prompt, so it has to be importable at runtime — and it has to stay true,
which is what kills hand-maintained specs. So the file is split by hand:

- **The prose is hand-written.** *Why* a rule exists and what breaks when it is
  ignored is the part a generator script could not produce, and the part a model
  most needs.
- **Every enumeration is interpolated** from the registry the editor actually
  reads — `CONTENT_FIELD_CONTROLS`, `GUEST_FIELDS`, `RENDERABLE_COMPONENT_TYPES`.

Add a content-field control and the spec grows a row on its own. Forget to, and
`spec.test.ts` fails. That is the half of "generated, never hand-written" worth
having, without the six-registry walker that kept this from shipping for months.

`docs/features/editor-specification.md` — the older plan — described a much
larger artifact and marked it **blocking** for AI seeding. It isn't. That plan
assumed a brief-plus-composer pipeline, which needed the full component
vocabulary, every trait and the whole style-manager surface. A pipeline where the
model emits `ProjectData` directly needs about a fifth of it: the envelope, a
closed type list, three invariants, the two data sources, and a worked example.

## What it contains

1. **The envelope** — exactly seven keys, and the fact that `assets` is forbidden.
2. **The component vocabulary** — a closed list, and the point that Undangon's
   runtime blocks are *one-line references*: `{ "type": "srg-comp-gift-1" }` is
   the entire gift section. A model never authors their insides.
3. **Three rules that break the published page**, each with a wrong-and-right
   pair.
4. **Both data sources** — `content` (authored) and `guest` (platform-owned).
5. **The control/type pairing table**, so `control: "date"` cannot be emitted
   with `type: "string"`.
6. **Design tokens, mobile-first devices, fonts**, and one complete example.

## The three invariants, and why they are the whole point

Each one renders correctly in the editor and fails only once published — which is
why they are stated as hard rules with examples rather than left to inference.

| Rule | What happens if broken |
|---|---|
| `components` is never an HTML string | GrapesJS parses it with `DOMParser`, absent in Node — **500 on the published page** |
| A bound node has no children and `editable: false` | The children win; the binding never shows |
| A field `name` is a plain identifier, and permanent | A dotted name resolves to nothing; a renamed one orphans every binding |

A fourth is enforced by the allowlist rather than stated as a rule: a component
type outside `RENDERABLE_COMPONENT_TYPES` does **not** error. It silently degrades
to a bare div, losing its styling, traits and script with nothing to show for it.
That silence is worse than a crash, and it is why `findUnrenderableTypes` returns
a list of paths rather than a boolean.

## Design tokens are a correctness decision, not a style one

The spec insists the palette is six CSS variables in a single `:root` rule, with
every node referencing `var(--…)`.

That is what keeps a generated template **editable**: recolouring becomes one rule
instead of forty class strings, and sections generated independently stay
coherent because they reference the same tokens rather than each inventing its
own beige. Every AI site builder that hard-codes colours per node produces output
nobody can maintain afterwards.

Honest limit, stated here so it is not promised elsewhere: this does not make the
palette a *content field*. Bindings resolve into `content` and `src` traits only,
never into CSS. "Customer recolours from the form" is a separate, small feature.

## The example is tested twice, on purpose

The worked example teaches more than the prose, because a model copies its shape
exactly. So a mistake there is reproduced in every template the generator writes.

- `packages/editor/src/spec/spec.test.ts` parses it out of the prompt text and
  checks it statically: seven keys, no HTML strings, only renderable types, legal
  control/type pairs.
- `apps/web/tests/e2e/spec-example.e2e.spec.ts` seeds it as a real invitation and
  fetches the published route: it renders, its bindings resolve to values rather
  than tokens, its runtime blocks appear, and its palette tokens reach the CSS.

If either fails, **the example is wrong, not the test.**

That has already happened once, and it is the argument for the e2e half. The
example first declared its font as `{ "family": "Cormorant Garamond" }`. The font
plugin requires `id` too — the Fontsource slug the `@font-face` URL is built from
— so it rejected the entry, emitted no `@font-face`, and the page fell back to a
system serif. Nothing threw. The static test passed. The only trace was a single
`Invalid font data received` line in a dev-server log, and every template
generated from that example would have inherited the bug.

## Where things are

- **Spec + allowlist:** `packages/editor/src/spec/{editor-spec,component-types,index}.ts`
- **Validators:** `findUnrenderableTypes` (this module), `assertNoHtmlStringsInPages`
  (`packages/editor/src/blocks/validate.ts`, also wired into the template save path)
- **Tests:** `packages/editor/src/spec/spec.test.ts`,
  `apps/web/tests/e2e/spec-example.e2e.spec.ts`

## Not built yet

- **The generator.** This is the contract; nothing consumes it yet.
- **A curated font catalogue.** The spec says "at most two families, prefer
  Fontsource" rather than naming any. The *picker* is no longer an undifferentiated
  list — it groups the catalogue by Fontsource category and pins what the template
  already uses ([fonts.md](./fonts.md)) — but that is grouping at runtime, for a
  person. The spec still ships no snapshot, and a model handed 2,000 families
  chooses worse than one handed 60 grouped by mood.
- **The style-manager property list.** Not included, because the spec tells the
  model to style with Tailwind classes rather than `styles[]` rules. If that ever
  reverses, the property list becomes mandatory — a property outside it applies but
  is invisible in the UI, so a designer could never edit it back.
