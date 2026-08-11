# Session handoff — AI template generator

> Working notes. Untracked on purpose. Everything durable is in
> `docs/features/ai-template-generator.md`; this is only what a fresh session
> cannot recover from the repo.

---

## Where things stand

**Branch:** `overhaul`. Nothing uncommitted.

- `a09e752` — Phase 4: stages ③④, assembly, the gauntlet.
- `c967479` — the Claude CLI transport, and the first real end-to-end run.

**The open question is answered.** See *"The question the design turned on,
answered"* in the generator doc for the numbers. Short version: a real brief
produced an AA palette, a shippable running order, and 9/9 sections through the
gauntlet, first attempt, for $0.65. Zero hex literals reached a node.

Generation output lands in `apps/web/generated-<ts>.json` and is gitignored.

---

## Two pre-existing failures — not caused by this work

Both confirmed on a clean tree by stashing. Do not go hunting for them.

1. **`turbo build --filter=web` fails prerendering `/testing-editor`.**
2. **`apps/api` typecheck reports 6 errors**, all in test files
   (`publish-endpoints.int.spec.ts`, `seats.int.spec.ts`).

Also: **`pnpm install` prunes `playwright` from the lockfile's `apps/api`
section.** That is pre-existing lockfile drift being reconciled, not damage —
`apps/api/package.json` never listed it. Playwright lives in `apps/web`.

---

## Verifying

```bash
pnpm --filter @repo/editor exec vitest run          # 150 tests, 8 files
cd apps/api && pnpm test:int                        # 312 tests, 25 files
pnpm --filter web test:e2e                          # 38 tests (~50s)
```

**Run these one at a time.** The e2e suite and the api integration suite seed the
same Postgres; run concurrently, global setup stalls for ten minutes and the e2e
run dies having passed 2 of 38. That failure looks alarming and means nothing.

---

## Persisting

Works end to end, verified against a live API. `apps/api/src/seeds/keys.ts`
provisions a `keys` row owned by `sys-admin` at boot; in development its value is
`dev-only-generator-key-change-me`, which is what the web app's `GEN_API_KEY`
should be set to locally. Outside development nothing is provisioned unless
`SEED_GENERATOR_API_KEY` is set.

A real run produced a `private` template owned by sys-admin in the platform space,
tagged `platform`/`ai-generated`, `meta.generator.reviewed: false`,
`listing.status: none`, with all 9 sections and 16 content fields intact.

## An open hole, found while building persistence

`assertNoHtmlStringsInPages` is wired into the **update** endpoints for templates
and blocks — and nowhere else. Verified against a live API:

- `PATCH /templates/update-template/:id` with a string `components` → **400**,
  naming the node.
- `POST /api/templates` with the same tree → **201, and it stores the string.**

So any authenticated user can still plant a tree that 500s the published page, on
`templates` or `invitations`. The generator routes around it (data goes through
the update endpoint) rather than relying on it. Closing it means a
collection-level `beforeChange` hook on all three — its own change, not done.

## What's next

1. **Close the hole above.**
2. **A thumbnail for persisted templates.** No `coverAsset`/`thumbnailAsset`, so a
   published one would render an empty card. Harmless while everything is private.
3. **A repair loop for stage ①.** Lower priority than it looked: the palette has
   now passed AA unprompted on every run, so this is hardening against a failure
   never actually observed. The contrast messages are already written to be handed
   straight back to a model.
4. **Chat refinement**, then **the operator UI** — last, on purpose.
