# AI template generator

> A mood, a look and a description in; a `ProjectData` out. Four stages, of which
> the two that need no model call are fully verified and the two that do are
> built but unexercised.

## The pipeline

```
prompt ─► ① design tokens ─► ② section plan ─► ③ per-section markup ─► ④ assemble
          enforced             enforced          validate + repair       + gauntlet
          (structured out)     (structured out)  (parallel)              (deterministic)
```

**① and ② are enforced by the API.** Both artifacts are flat and enum-constrained,
so structured outputs can guarantee their shape — a malformed one is a retry, not
a parse.

**③ cannot be.** A component tree is recursive (`components` contains components)
and recursive schemas are unsupported, so there is no schema to enforce. The only
honest design is generate → validate → repair, which is exactly what it does.

**④ is deterministic and has no model in it at all.** That is the point: a model
is good at "what should this section look like" and bad at remembering that the
envelope takes seven keys, that `assets` is forbidden, or that the content
record's id is `values`. Those are fixed facts, so a bug there is fixed once for
every template ever generated.

## Running it

```bash
pnpm --filter web gen:brief                # stages ① and ② — the cheap falsification
pnpm --filter web gen:template             # all four — writes generated-<ts>.json
pnpm --filter web gen:template -- --persist  # …and creates a private platform template
```

Both take `"<look>" "<mood>" "<description>"`, or fall back to a reference brief.

### Two transports

The prompts, the schemas and every gate are identical across both; the only thing
that varies is how the bytes reach the model (`model.ts`).

| | when | structured output |
|---|---|---|
| **`sdk`** | `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` is set | `output_config.format` |
| **`claude-cli`** | otherwise, if `claude` is on `PATH` | `--json-schema` |

`GEN_BACKEND=sdk\|cli` forces one. The key wins by default because exporting one
is an explicit choice, and the SDK is the transport a server-side generator would
eventually use.

**The CLI path exists because most people hold a Claude Code subscription rather
than an API key** — and that, not any design problem, is why the generated output
went unjudged for as long as it did. It runs `claude -p` with `--tools ""` (this
is a model call, not an agent: a section writer that went off to read the repo
would be generating from the wrong context), `--safe-mode` (the operator's local
skills and hooks must not change what a template looks like), and a temp `cwd` —
run from the repo, the CLI discovers `CLAUDE.md` and would hand the model this
project's contributor guidance as context for designing a wedding invitation.

Two things the CLI cannot express: `max_tokens` (its defaults are well above what
any stage asks for) and `cache_control` (it manages its own caching). Neither
affects correctness. It does report `total_cost_usd`, which the SDK path has no
equivalent for, so a run prints its cost only on the CLI transport.

CLIs rather than a panel screen: this is an experiment an operator runs a handful
of times while looking at what comes back.

## Persisting

**Opt-in, via `--persist`.** The default still writes a file and stops, because a
generator that writes rows before anyone has looked at its output builds a catalog
nobody vetted. Needs `GEN_API_KEY` and `GEN_API_URL`.

`GEN_API_KEY` is a row in the platform's own **`keys`** collection, not
`users.apiKey`: a key there is named, owned and independently revocable, so the
generator's credential can be withdrawn without touching the operator account it
acts as. `authNormalize` resolves it back to its `owner`, which is what makes
`keys API-Key …` authenticate as that user.

It is its own variable rather than the web app's `SERVER_API_KEY` because the key
resolves to the user that owns it — so this one decides which account owns every
generated template. That is a provenance decision, and conflating it with the web
app's service credential would make it an accident of configuration. **It must be
owned by the platform operator account (`sys-admin`).**

`apps/api/src/seeds/keys.ts` provisions one at boot. In development it takes an
obvious placeholder value; outside development it is not created at all unless
`SEED_GENERATOR_API_KEY` is set, on the same reasoning `seedFirstUser` refuses to
create default-password superusers there. It is skipped in tests, where one
Payload boots per vitest worker and `keys` has no unique index to arbitrate a
race.

The provenance rules from `ai-template-seeding.md` §Provenance, and where each is
actually enforced:

| rule | how |
|---|---|
| `private` first | `visibility` is never sent; the column defaults to it |
| owned by the platform space | the key's `owner` — `attachTeamBeforeChange` files it in that account's personal team |
| labelled a platform template | the `ai-generated` and `platform` tags, plus `meta.generator` |
| human review before publish | nothing here can publish; `PATCH /templates/publish/:id` is the only writer of `visibility` and is never called |
| obviously fictional names | stage ①'s house style — placeholders live in `contentFields`, not prose |

### Why two requests

The row is created first, then the project JSON goes through
`PATCH /update-template/:id` — because **that endpoint is where
`assertNoHtmlStringsInPages` lives.** A plain `POST /api/templates` writes `data`
with no such check.

That is not a hypothetical. Posting a tree whose `components` is an HTML string
to the create path returns **201 and stores the string**; the same tree through
the update endpoint returns **400** naming the exact node. The gauntlet already
ran locally, so this is belt-and-braces — but a generator that reached the
database by a route the editor cannot use would be a second write path to keep
honest, and the first to rot.

### A bug this surfaced

Every `owner` field — on `templates`, `invitations`, `blocks`, `block-packs`,
`media` and `media-thumbnails` — defaulted to `req.user?.id`, hand-copied six
times. Under API-key auth `req.user` is a document from the `keys` collection, so
that is the **key's** id, and the row was filed against a user that does not
exist:

```
insert or update on table "templates" violates foreign key constraint
"templates_owner_id_users_id_fk"   Key (owner_id)=(18) is not present in "users"
```

A 500 was the lucky outcome — it only failed loudly because `keys.id` and
`users.id` are separate sequences; where the numbers collided it would have
silently filed content under an unrelated user. Latent until now only because
nothing used a key: the seed that creates one was commented out.

The six copies are now one `OwnerField` (`apps/api/src/fields/owner-field.ts`)
that routes the default through `authNormalize` — the one place that knows a
credential may be a key. `attachTeamBeforeChange` always went through it, which
is why `team` resolved correctly on the very request whose `owner` did not.
Regression test in `keys.int.spec.ts`; it reproduces the foreign-key violation
when reverted.

> **Known gap, wider than this feature.** `assertNoHtmlStringsInPages` is wired
> into the *update* endpoints for templates and blocks and nowhere else, so any
> authenticated user can still plant an unrenderable tree via a plain create on
> `templates` or `invitations`. The generator routes around it rather than
> relying on it. Closing it properly means a collection-level `beforeChange`
> hook on all three, which is its own change.

## The stages

**① Design tokens** — six colour tokens, two Fontsource families, and the content
fields the customer will fill. Named by role (`ink`, not `darkBrown`) so the model
commits to what each is *for* before picking a value.

**② Section plan** — the running order, as a flat list. The human review point:
confirming the shape of a page is instant, and far better than regenerating eight
sections because the order was wrong.

**③ Section markup** — one call per section, in parallel, against the tokens.

Per-section rather than whole-page because a whole page fails as a whole page. A
smaller tree validates better, a bad section retries alone, and — the one that
decides the product — a later *"make the cover warmer"* regenerates one section
instead of the document.

A generated section is validated by **assembling a throwaway single-section
project and running the real gates over it**, rather than inventing a second,
weaker rule set for fragments. The section that passes is checked the way the
finished document will be.

**④ Assembly + gauntlet** — `assembleTemplate` builds the envelope, the `:root`
palette rule, the content source and the page; then every gate runs.

Both CLIs share one cached system prefix, and stage ③ caches `EDITOR_SPEC`, so the
first section pays for the spec and the rest read it. That is most of why
per-section generation is affordable.

## Three decisions worth keeping

**Section kinds are `blocks.role`, not a new vocabulary.** The marketplace already
has a taxonomy for "what kind of section is this". Reusing it means a generated
plan and a designer's block library describe the same thing the same way — and it
is how `runtimeBlockForRole` knows which sections are *placed* rather than
authored.

**Four kinds are never generated.** `cover`, `rsvp`, `wishes` and `gift` are
existing components: `{ "type": "srg-comp-gift-1" }` yields the whole section,
styled, locked and wired to its endpoints. The model decides *where* they go and
nothing else. All the complexity you would worry about handing a model is behind a
one-line reference — and a generated imitation of the RSVP form would be a dead
form that silently collects nothing.

**Contrast is a gate, not a lint.** `/accessibility` commits publicly to WCAG 2.2
Level AA and names contrast specifically. A model is very good at picking colours
that feel right together and quite bad at knowing whether they pass; sage on cream
looks tasteful in a swatch and is unreadable on a phone in daylight. So
`paletteProblems` measures every pair and returns the numbers —
*"`muted` on `bg` is 2.8:1, needs 4.5:1"* is something a model can act on;
*"palette failed contrast"* is not.

`accent` is held to 3:1 rather than 4.5:1 because it is a rule or an icon, not
running text. Holding it to 4.5 rejects most usable palettes and pushes the model
toward muddy colours.

## The gauntlet

Ordered cheapest-first, and every gate exists because the failure it catches is
**silent** — the project looks correct in the editor and misbehaves only once a
customer publishes.

| Gate | Catches | Where |
|---|---|---|
| Envelope | An eighth top-level key; `assets`; a non-draft `state` | pure |
| Fonts | A family with no Fontsource `id` — no `@font-face`, silent fallback | pure |
| Content fields | An illegal `control`/`type` pair; a name that is not an identifier; no fields at all | pure |
| HTML strings | A string `components` at any depth — a 500 on the published page | pure |
| Component types | A type that degrades to a bare div, losing styling and behaviour | pure |
| **Headless render** | **Everything else** | `apps/web` |

The render gate is the one that matters. `TemplateDataSchema` types `pages` as
`array<object>`, so "it validates" says almost nothing; most of what makes a
project correct is invariant, not shape. Running the real renderer at
`production` and requiring non-empty HTML **and** CSS catches the whole class at
once. Empty CSS is a failure, not a curiosity — it is the Tailwind-parity bug in
a different costume.

Problems are returned as a list, never thrown one at a time: a generator repairs a
whole document per round-trip, so surfacing one failure at a time would cost a
model call each. Each message is written to be handed straight back — *"`muted` on
`bg` is 2.8:1, needs 4.5:1"* is actionable; *"palette failed contrast"* is not.

## What is verified, and what is not

**Verified, and tested:** the whole deterministic half. `assembleTemplate` and the
pure gates have 34 unit tests, and `assembled-template.e2e.spec.ts` publishes an
assembled template and proves it renders — palette tokens resolving, a content
binding showing its placeholder, a runtime block placed by type alone, and its
font actually loading. That holds with no API credentials, which is the point.

Also verified by running: module resolution, the zod schemas, `zodOutputFormat`
against **zod 4** (the SDK's helper calls `z.toJSONSchema`, so v4 is what it
targets — the open risk in the plan), and prompt assembly.

### The question the design turned on, answered

> Given *"elegant Javanese, sage and cream"*, does the model produce a palette
> that passes AA, a running order a human would ship, and sections that survive
> the gauntlet?

Yes, on all three, first attempt, on the `claude-cli` transport:

- **Palette** passed AA with no repair, and every `control`/`type` pairing was
  legal across 15 content fields — named and labelled in Indonesian, in the
  register the house style asks for.
- **Plan** came back as ten sections with `cover`, `rsvp`, `wishes` and `gift`
  correctly identified as placed rather than authored, and notes carrying real
  design discipline ("air is the motif… the calm has to come from spacing, not
  ornament").
- **Sections** — 9 of 9 passed the gauntlet. **Zero hex literals reached a node**:
  all six colours appear only in the `:root` rule, with 65 `var(--…)` references
  and 16 `data-variable` bindings across the tree. That is the single discipline
  the whole recolour-by-one-rule design depends on, and it held unprompted.

Stages ①② cost **$0.20**; all four cost **$0.65**. Run `gen:brief` first anyway —
it is the cheap half and it is where a bad brief shows up.

**Still not verified:** the SDK transport past its auth boundary, and whether a
*failing* palette repairs — no run has produced one, so stage ①'s repair path is
still unexercised (it does not exist yet; see *Not built*).

## Three notes on the toolchain

- **`thinking` is deliberately absent.** Adaptive thinking is the default on
  Claude Opus 5, so omitting it is equivalent to asking for it — and the SDK's
  non-beta typings still only admit the older `enabled`/`disabled` literals, so
  spelling it out does not compile.
- **`output_config.format` is the key `.parse()` infers from.** Get it wrong and
  `parsed_output` types as `never` rather than erroring at the call site, which is
  a confusing five minutes.
- **The CLIs run under `tsconfig.scripts.json`, not the app's config.** The app
  sets `"jsx": "preserve"` because Next does the transform itself; `tsx` has no
  such downstream step, so it hands "preserve" to esbuild, which falls back to the
  *classic* runtime and emits `React.createElement`. The gauntlet imports the
  runtime editor plugins and those carry a JSX `icon`, so without the override
  every `gen:template` run dies on `ReferenceError: React is not defined` — at
  import time, before stage ①, which is at least the cheap place to fail.

## Why it lives in `apps/web`

The plan left this open. The render gate needs `renderProjectData` *and* the
runtime plugins, and those live in `apps/web` behind `@/` path aliases that do not
resolve elsewhere — `apps/api` also imports only the pure `@repo/editor`
submodules today, so the render path would drag `grapesjs` into the server bundle
for the first time.

So the deterministic, reusable half (`assembleTemplate`, the pure gates, contrast,
the role→block mapping) sits in `packages/editor/src/spec/` where it is testable
and importable anywhere, and only the model calls, the render gate and the CLIs
sit in `apps/web`. Moving to a `system-admin` Payload endpoint later means moving
the four block plugins into `packages/editor` first; nothing else in the split
would change.

## Where things are

- **Pure half:** `packages/editor/src/spec/{assemble,validate-project,palette,component-types}.ts`
- **Transports:** `apps/web/components/pages/template-generator/model.ts`
- **Persistence:** `.../persist.ts`
- **Model calls:** `apps/web/components/pages/template-generator/{generate,section}.ts`
- **Render gate:** `.../gauntlet.ts` · **CLIs:** `.../cli.ts`, `.../cli-template.ts`
- **The contract stage ③ is given:** [`editor-spec.md`](./editor-spec.md)
- **Tests:** `packages/editor/src/spec/{assemble,palette,spec}.test.ts`,
  `apps/web/tests/e2e/assembled-template.e2e.spec.ts`

## Not built

- **A thumbnail.** A persisted template has no `coverAsset` or `thumbnailAsset`,
  so it will look empty anywhere the catalog renders a card. Not a problem while
  everything is `private`, and the first thing to hit when one is published.
- **A repair loop for stage ①.** Sections repair themselves; a failing palette
  just reports and exits. Feeding contrast numbers back would be a small addition,
  and the messages are already written for it.
- **Chat refinement** — the thing that makes this feel like a product rather than
  a one-shot generator. Cheap by construction: a token edit needs no generation at
  all, and a section swap regenerates one section, *because* tokens are
  centralised and sections are independent.
- **The operator UI.** Deliberately last.
