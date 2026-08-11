# AI template generator — stages ① and ②

> Design tokens and a section plan from a mood, a look and a description. No
> markup yet, on purpose — this is the half that can be *enforced*, and the step
> that decides whether the rest is worth building.

## Why only half

A model cannot be constrained to emit a valid page tree. Structured outputs do
not support recursive schemas, and `components` contains components — so the
markup stage is necessarily validate-and-repair, and expensive to get wrong.

Tokens and a running order are flat and enum-constrained. The API can enforce
their shape, which makes a malformed one a retry rather than a parse. Building
that half first means the premise can be falsified for a few thousand tokens:

> Given *"elegant Javanese, sage and cream"*, does the model produce a palette
> that passes AA and a running order a human would ship?

If yes, stage ③ is engineering. If no, stop.

## Running it

```bash
pnpm --filter web gen:brief                       # the reference brief
pnpm --filter web gen:brief "<look>" "<mood>" "<description>"
```

Needs `ANTHROPIC_API_KEY` or an `ant auth login` profile — the client resolves
either, so no key is ever inlined. Nothing is persisted; it prints and exits.

A CLI rather than a panel screen deliberately. This is an experiment an operator
runs a handful of times while judging output. Wiring it into the UI before
knowing whether the output is any good would be building the second thing first.

## The two stages

**① Design tokens** — six colour tokens, two Fontsource families, and the content
fields the customer will fill. Named by role (`ink`, not `darkBrown`) so the model
commits to what each is *for* before picking a value.

**② Section plan** — the running order, as a flat list. This is the human review
point: confirming the shape of a page is instant and cheap, and far better than
regenerating eight sections because the order was wrong.

Both share one cached system prefix, so the second call reads the first's cache.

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

## What is verified, and what is not

Verified by running it: module resolution, the zod schemas, `zodOutputFormat`
against **zod 4** (the SDK's helper calls `z.toJSONSchema`, so v4 is what it
targets — this was the open risk in the plan), prompt assembly, and the client
reaching the auth boundary. The pure logic — contrast maths against the WCAG
reference values, the control/type pairing, the role→block mapping — is covered by
13 unit tests.

**Not verified: the model output itself.** There were no credentials in the
environment when this was written, so the falsification run has not happened. The
question at the top of this document is still open. Run the CLI before building
stage ③.

## Two typings notes

- **`thinking` is deliberately absent.** Adaptive thinking is the default on
  Claude Opus 5, so omitting it is equivalent to asking for it — and the SDK's
  non-beta typings still only admit the older `enabled`/`disabled` literals, so
  spelling it out does not compile.
- **`output_config.format` is the key `.parse()` infers from.** Get it wrong and
  `parsed_output` types as `never` rather than erroring at the call site, which is
  a confusing five minutes.

## Where things are

- **Schemas:** `apps/web/components/pages/template-generator/brief.ts`
- **Calls:** `.../generate.ts` · **CLI:** `.../cli.ts`
- **Contrast + role mapping:** `packages/editor/src/spec/{palette,component-types}.ts`
- **The contract for stage ③:** [`editor-spec.md`](./editor-spec.md)

## Not built

- **Stage ③** — per-section markup, generated in parallel against the tokens.
- **Stage ④** — assembly and the validator gauntlet, ending in a headless render.
  Note the placement constraint: `renderProjectData` needs the runtime plugins,
  which live in `apps/web` behind `@/` aliases, so either the generator stays here
  or those plugins move into `packages/editor` first.
- **Persistence.** Nothing writes a template row. When it does, the rules from
  `ai-template-seeding.md` §Provenance carry over unchanged: `private` first,
  owned by the platform space, labelled a platform template, human review before
  publish, and placeholder names that are obviously fictional.
- **A repair loop.** Contrast and field problems are reported, not fed back.
