# 0011 — One attendance surface, two write paths

- **Status:** Accepted
- **Date:** 2026-08-14
- **Source:** [`../features/guestbook-wishes.md`](../features/guestbook-wishes.md) ·
  [`../features/rsvp-guests.md`](../features/rsvp-guests.md) ·
  supersedes the "attendance on a wish is not an RSVP" reasoning in
  `apps/api/src/collections/Wishes/statuses.ts`

## Context

Two blocks asked the same question, in the same words.

The Wishes block carried a *Hadir / Tidak Hadir / Mungkin* selector under the heading
**"Konfirmasi kehadiran"** — character for character the heading the RSVP block uses for its own
`<h3>`. Put both on one page, which nothing prevented, and a guest answered twice. The two answers
went to two tables and meant two different things: one a badge on a message, the other a number a
host caters against.

The obvious fix — delete attendance from Wishes, keep RSVP — had a hole. **The RSVP block was inert
without a `?to=` code**, and a free team has `maxGuests: 0`, so it has no guests and therefore no
codes. Deleting the wish selector would have left the free tier unable to ask the one question every
invitation asks. Nesting the RSVP block inside the Wishes block (which has always been possible —
neither type sets `droppable`) does not help either: a nested RSVP still hid its form.

So the duplication was not an accident of two features drifting. It was the free tier reaching for
attendance through the only door it had.

## Decision

**The RSVP block is the only block that asks about attendance**, on both tiers, and it chooses where
the answer lands by whether the reader holds a capability.

| Reader | Posts to | Lands on | Countable? |
|---|---|---|---|
| has `?to=<code>` | `/invitations/rsvp/:code` | `guests.rsvp` | **yes** — seats, catering, check-in |
| no code | `/invitations/public/:slug/wishes` | a `wishes` row with **no message** | no — self-declared |

The Wishes block is messages only. `wishes.attendance` survives, because rows written before this
carry a real value and the badge that renders them would otherwise erase what those people said.

Five choices this settles:

1. **The endpoint is chosen by the presence of a code, never by a trait or a prop.** A trait is
   something a designer can set; a capability is something a reader either has or does not. This is
   the entire boundary being defended — an unauthenticated form must not be able to move a catered
   number — so it cannot rest on a value stored in the document.

2. **Both shapes go to the one existing endpoint, not a new one.** `WishCreateHandler` already
   carries every guard an uncapability-protected write needs: rate limit, honeypot, link quarantine,
   duplicate suppression, per-invitation ceiling. A second route would be a second place to forget
   one, and a second rate-limit bucket for the same abuse.

3. **`wishes.message` becomes nullable rather than gaining a `kind` discriminator.** The table now
   holds two shapes, distinguished by whether `message` exists, and the public wall filters on
   exactly that (`message: { exists: true }`). A `kind` column would encode in data what the data
   already says, and would then be able to disagree with it. The honest one-line description of the
   collection is *what somebody holding the link told the host* — a message, an attendance, or both.

4. **A correction makes a second row; it does not edit the first.** With no message to compare, the
   duplicate window keys on name **and attendance**, so somebody who taps *Hadir* then *Tidak Hadir*
   is not handed the first row back with their change swallowed. Rewriting is not available:
   `attendance` is `immutableAfterCreate`, because a stored declaration under somebody's name is
   never something we rewrite. Two honest rows beat one edited one, and the only reader is the host.

5. **`allowPublicRsvp` is a host switch, defaulted on.** A host running a strict list — seats
   counted, catering booked — can require the personalised link and get the old behaviour back. It
   defaults on because the default reader of a published invitation is somebody a link was forwarded
   to.

## Consequences

- **The free tier gains a real capability, and the paid line has to be stated more carefully.** Free
  gets a self-declared answer: no seats, no party size, no check-in QR, and nothing counted. Paid
  gets the guest list, party size clamped to `seats`, `attendingHeads`, and the door QR. `plans.ts`
  markets the free one as *"Konfirmasi kehadiran sederhana (tanpa daftar tamu)"* and still refuses
  the word RSVP — the note above that list is about exactly this over-promise.
- **`/security` had to be rewritten, and that outranked the rest of this change.** It claimed the
  in-memory rate limiter was "a backstop for RSVP and check-in — their security rests on an
  unguessable code", and that the wishes wall was the *one* place with no key. Public-mode RSVP made
  both sentences false. A public page that promises a control it does not have is a
  misrepresentation; a gap stated plainly is defensible. → [RISKS](../RISKS.md)
- **`attendingHeads` is unchanged and must stay that way.** `rsvpTotals()` reads `guests` and only
  `guests`. If anything ever joins `wishes.attendance` into a total, this ADR is what it is
  contradicting.
- **A message-less row must never reach the wall.** It would render as a blank card on somebody's
  wedding page. One `where` clause stands between those two facts.
- **The duplicate guard needed an explicit null branch, and the bug was silent.**
  `{ message: { equals: undefined } }` compiles to `message = NULL` in the Postgres adapter — which
  matches nothing — so the guard would have kept returning zero rows and every double tap would have
  stored another row, with no error anywhere. `equals: null` is the spelling that becomes `IS NULL`.
  There is a test whose only job is to catch this.
- **The `down` migration deletes rows.** `SET NOT NULL` fails while any declaration exists, and
  backfilling `''` would be worse — an empty string passes the wall's `IS NOT NULL` filter and comes
  back as a blank card. Read the migration header before reverting.
- **Nesting still works and is now harmless.** An RSVP block can be dropped inside a Wishes block;
  the two scripts scope by `data-rsvp` and `data-wish` with separate re-entrancy guards. It just no
  longer produces two attendance questions, because only one block has one.
- The Wishes panel gained an *Attendance only* count and filter, because folding declarations into
  "On the page" would report a number a host could disprove by opening their own invitation.
