# Wishes — *Ucapan & Doa*

> The public message wall on a published invitation, as an editor block. Also the
> naming problem it walks into, which is the part most likely to be re-conflated
> by whoever reads this next.

## First, the three things that all get called "guestbook"

Getting these apart is what makes the paywall principled instead of arbitrary.

| Job | What it is | Identity | Countable? | Needs the guest list? |
|---|---|---|---|---|
| **Konfirmasi Kehadiran** (RSVP) | An answer from a *known, invited* person | Guest row + `?to=` code | Yes — seats, catering, check-in | **Yes** → paid |
| **Ucapan & Doa** (wishes) | A message from *anyone with the link* | A name they typed themselves | No | **No** → free |
| **Buku tamu** (arrival register) | Who actually *turned up* | Code scanned at the door | Yes | Yes → paid |

The split is **countable vs. social**. RSVP exists to produce a number you can
cater against, and that requires knowing who is answering — which is the part that
costs money. Wishes exist to produce warmth and return visits, which needs no
identity at all.

> **Never call this block "Buku Tamu".** In an Indonesian venue that is the book at
> the door, and *that* is already built here as QR check-in. Two features under one
> name is a support burden that never goes away.

### Why free, specifically

Because the RSVP block is **inert on a free plan**. A free team has `maxGuests: 0`
→ no guests → no codes → every visitor hits the "open this from your personal
link" branch. Before wishes, a free invitation had no interactive feature at all.
Wishes is the free tier's only channel back from its readers, and the sharing it
drives is what sells the paid tiers.

### This block no longer asks about attendance

It used to, under the heading *"Konfirmasi kehadiran"* — **character for character
the heading the RSVP block uses for its own `<h3>`**. Both blocks on one page asked a
guest the same question twice, and the two answers went to two tables meaning two
different things. See [ADR 0011](../decisions/0011-one-attendance-surface-two-write-paths.md).

The RSVP block owns the question now, on **both** tiers — including for a reader with
no `?to=` code, which is what used to make this block the free tier's only way to ask.

**The table still receives attendance, from the other direction.** A code-less answer
posts to this endpoint and is stored as a row with **no message**:

| `message` | `attendance` | What it is | On the wall? |
|---|---|---|---|
| set | usually `unknown` | a wish, from this block | yes |
| **null** | set | a code-less answer from the RSVP block | **no** |

So the boundary that matters is unchanged, and it is the reason these are two tables:
attendance here is **self-declared** and lands on the row, never on the guest. Nothing
in `Wishes/` writes to `guests.rsvp`, and `attendingHeads` reads `guests` and only
`guests`. Keeping the two vocabularies in separate modules (`Wishes/statuses.ts` vs
`Guests/code.ts`) is what stops a future refactor from quietly joining them.

`wishes.attendance` and its badge survive because rows written before this change carry
a real value; erasing the badge would erase what those people said. New wishes leave it
`unknown`.

## What this changed about the system's security story

`POST /invitations/public/:slug/wishes` is **the anonymous write with no capability
in front of it**, and it now serves two things: a wish, and a code-less attendance
answer. Every other public route is reached by an unguessable code, so
`utils/rate-limit.ts` there is a backstop against somebody *already holding* a real
link. Here it is a primary control, and a weak one — per-process, reset on deploy.

That invalidated a claim already written down: the limiter's docstring opened
*"every anonymous route this guards is reached by an unguessable code"*, and
`/security` reasoned from the same premise. **Both were rewritten in the same
change.** A stale security rationale is worse than none, because it is what the
next person reasons from.

The guards that replace the missing key:

| Guard | Behaviour, and why that behaviour |
|---|---|
| Rate limit | reads 60/min, writes 5/10min per client key |
| Honeypot (`website`) | filled ⇒ **201, nothing stored**. Telling a bot it failed is free tuning feedback for the bot |
| Link quarantine | a message with a URL is stored `hidden` + `hiddenReason: 'link'`, never rejected — the real person who pasted their Instagram is not lost, and the host sees it under *Needs review*. Skipped when there is no message: an attendance row in *Needs review* is one a host can neither read nor judge |
| Duplicates | same name + message within 5 min returns the existing row. A double tap on a phone with two bars is not two wishes. With **no** message it keys on name + `attendance` instead — so *Hadir* then *Tidak Hadir* is a correction, not a duplicate. Note `{ message: { equals: undefined } }` compiles to `message = NULL` and matches nothing; `equals: null` is the spelling that means *is null*, and a test exists solely to catch that regression |
| Cap | 1000 rows per invitation — an **abuse ceiling applied to everyone**, not a plan limit. Counts attendance rows too |
| `wishesClosed` | the host's off switch, because an invitation stays up for years. Closes **both** shapes, since both arrive here |

The response is deliberately the same 201 for a stored wish, a suppressed
duplicate and a honeypot trip. The only caller who can tell them apart is the one
who can look at the wall afterwards.

## Moderation: hide, delete — never edit

`name`, `message` and `attendance` carry `access: { update: () => false }`. A host
may take a wish down; a host may **not** rewrite it and leave it published under
somebody else's name. That immutability is also why a changed attendance answer
becomes a second row rather than an edit to the first. That is enforced by the field, not by the panel declining to
offer it — "the UI doesn't have a button" is not a control.

*Needs review* is **not a third status**. It is `hidden` + `hiddenReason: 'link'`,
so the public query stays the single condition `status === 'visible'` and never has
to learn about triage.

## The block renders its list in the browser, and that is not a shortcut

GrapesJS data collections exist in the library but are wired up nowhere in this
codebase, and both reserved data sources (`content`, `guest`) are single-record by
construction. There is no server-side or canvas-side primitive that renders N of
anything.

So the script **clones a designer-styled template item**. Consequences worth
knowing:

- This feature does **not** wait on the repeater work that still blocks digital
  gift and photo galleries.
- The template item ships with a real class (`srg-wish-item`). GrapesJS styles a
  component through its classes when it has any, so whatever the designer does
  lands on `.srg-wish-item` and every clone inherits it. Clones drop their `id` so
  the rendered DOM stays valid.
- Wish text is written with `textContent`, never `innerHTML`. It is a string a
  stranger typed into a public form, rendered on somebody's wedding page.

### The block contract, same as the other two

Component **definitions** (an HTML string is parsed with `DOMParser`, which does
not exist in Node — it 500s the published page once placed), `data-wish="…"` hooks
rather than classes or structure, a re-entrancy guard, and **`[data-env]` absent ⇒
`"editor"`** (defaulting to `"production"` was a real shipped bug on both earlier
blocks).

`previewState` paints one state on the canvas — *form + wishes · no wishes yet ·
just sent · submissions closed* — offline, with no listeners and no fetch, and
returns before any runtime code. In the list state it appends two extra sample
clones beside the template so a designer can see the spacing between items rather
than guess it from one.

## The RSVP block gained a code-less mode

Its form used to be hidden entirely without `?to=<code>`, and a free team has
`maxGuests: 0` — no guests, no codes — so a free invitation could not ask about
attendance at all. It now shows a **name field** and a honeypot to a reader with no
code, and posts here.

Party size and the check-in QR stay hidden on that path: there are no `seats` to clamp
a number against and no code to put in a QR. The `allowPublicRsvp` trait turns it off
for a host running a strict list, restoring the old notice.

Consequence worth stating: an unknown or forwarded code is **indistinguishable from no
code**, because `renderPublicProject` stamps `data-guest-code` only for a guest that
actually resolved. A stale link therefore degrades to the public form rather than to a
dead end.

## The RSVP block lost its private message

It had an "Ucapan (opsional)" textarea that wrote `guests.rsvp.message`. That field
was **write-only in practice**: no panel surface ever rendered it, so hosts had been
collecting private notes nobody in the product could read. Wishes now covers
messages, publicly and readably, so the field and its column were removed in
`20260809_112155_wishes_wall`.

**The column drop is destructive and irreversible** — read the migration's header
before running it against production. It was verified as holding zero non-empty
values in development.

## Where things are

- **Collection:** `apps/api/src/collections/Wishes/{index,access,hooks,statuses}.ts`
- **Endpoints:** `Wishes/endpoints/wishes-public.ts`, mounted on `Invitations`
- **Moderation:** plain `PATCH`/`DELETE /wishes/:id` — no custom endpoint, because
  collection + field access make the guarantee stronger than a handler would
- **Block:** `apps/web/components/pages/editor/plugins/wishes-block.tsx`
- **The other writer:** `apps/web/components/pages/editor/plugins/rsvp-block.tsx`
  (its code-less branch posts here)
- **Panel:** `apps/web/components/pages/panel/wishes/wishes-panel.tsx` (fourth tab)
- **Tests:** `apps/api/tests/int/wishes.int.spec.ts` (see the
  *attendance without a code* block), `apps/web/tests/e2e/wishes.e2e.spec.ts`,
  `apps/web/tests/e2e/public-rsvp.e2e.spec.ts`

## Not built, deliberately

- **Pre-moderation.** Wishes publish immediately; a wall that fills up behind an
  approval queue does not do the job it exists for.
- **Retention.** Nothing sweeps an old wall — same missing scheduler as the guest
  list. Deleting the invitation still removes every wish with it.
- **A takedown route for the writer.** Only the customer can hide or delete. A
  writer must ask them, or `privacy@`; the privacy policy says exactly that rather
  than implying self-service.
- **Shared-storage rate limiting.** The single highest-value hardening item, and
  the one the security page now names.
