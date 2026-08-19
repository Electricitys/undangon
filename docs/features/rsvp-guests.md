# Guests, RSVP and QR check-in

> How an invitation learns *who* it was sent to. The guest list, the unguessable
> per-guest code, the personalised render, the WhatsApp composer, and the door.
> Also the four traps this feature walked into, which are the parts worth reading.

## The problem it solves

A published invitation was a page. Anyone with the link saw the same thing, the
host had no idea who had opened it, and "are you coming?" happened in a group
chat and a spreadsheet.

So: **the host keeps a guest list, each guest gets their own link, and their
answer comes back to the panel.**

## The shape

```
guests.code  ──▶  /i/<slug>?to=<code>  ──▶  guest data source  ──▶  bindings + RSVP block
                                                                          │
                                                    POST /invitations/rsvp/:code
                                                                          │
                                                                    guests.rsvp
```

| Concern | Where it lives | Why |
|---|---|---|
| The guest | `guests` collection (one new collection) | Rows belong to an invitation and carry its `team`, denormalised, so access control is one `team in […]` clause |
| The capability | `guests.code`, unique, server-generated | The whole access model of a personalised link |
| Message templates | `invitations.guestMessages` (**array field**) | No independent access control needed, and deleted with the invitation for free |
| The usher link | `invitations.checkinCode`, unique, nullable | Same idiom as `teams.joinCode`; rotate to revoke |
| Plan gate | `plans.features.{maxGuests,guestCheckin}` | Two tunable entitlements, so which tier gets what is an operator decision |

**One new collection.** Everything else is a column or an array field — a
deliberate answer to "won't this make the API bulky?".

## Why it lives in `apps/api`

The alternative considered was a separate guest/RSVP service. It was rejected for
reasons specific to this repo, not on general principle:

1. **Authorisation cannot be duplicated safely.** Every guest write asks "is this
   user a *seated* member of the invitation's team?" — `content-access.ts`,
   `team-seats.ts` and `entitlements.ts`, files that deliberately fail open and
   whose own comments warn that a bug in them silently strips write access from
   paying customers. A second service either re-implements them or calls back per
   request.
2. **Guest capacity is a plan entitlement**, resolved from `plans` +
   `subscriptions` in the same database.
3. **The render path would pay for it.** `?to=` injects a data source inside
   `renderProjectData`; a split means a second network hop on the highest-traffic
   anonymous page in the product.

What could legitimately split later is **outbound delivery** — and in v1 there is
none, because sending is a `wa.me` deep link from the host's own phone.

## The two tiers are different products

- **`maxGuests > 0`** — a saved list: codes, personalised links, RSVP replies,
  check-in.
- **`maxGuests === 0`** — no stored guests, and **no cap either**. The composer
  becomes a quick-send: type a name, open WhatsApp, repeat, forever.

This is why the free-tier empty state is an explanation rather than a disabled
table. "Your plan allows 0 guests" would describe a feature they *have* as one
they have run out of.

## The guest data source

Mirrors content fields exactly, which is what made it cheap:

```
guest.values.<field>
  └─ data.dataSources[{ id: "guest" }].records[{ id: "values" }][field]
```

- Fields are **fixed and platform-owned** (`GUEST_FIELDS`), because the vocabulary
  comes from the guests table rather than from a designer. The source is locked in
  the Data Sources panel alongside `content` — see
  `packages/editor/src/data-sources/reserved.ts`, which exists because that lock is
  checked in three separate places.
- `greeting` is derived (`salutation + name`) so a designer binds one element
  instead of two and lives with the stray space for every guest with no honorific.
- Merged **unconditionally** in `renderProjectData`, including with `null`. Most
  views carry no `?to=` at all, and an empty record is what makes
  `Kepada {guest.values.greeting}` degrade to `Kepada ` instead of pointing at a
  source that does not exist.
- Seeded with `SAMPLE_GUEST` on the editor canvas and **stripped on save**
  (`withoutGuestValues`) — unlike `content`, whose schema is the designer's
  authored field list and must survive.

## A reader with no code can still answer

The block used to hide its form without `?to=<code>`, on the reasoning that there was
nobody to answer for. That was right about the data and wrong about the product: a free
team has `maxGuests: 0`, so it has **no codes at all**, and the block was therefore
inert on every free invitation. Attendance had leaked into the Wishes block instead,
where it asked the same question in the same words —
[ADR 0011](../decisions/0011-one-attendance-surface-two-write-paths.md).

So the block now has two write paths, and **which one it uses is decided by whether the
reader holds a capability — never by a trait**:

| Reader | Posts to | Lands on | Countable? |
|---|---|---|---|
| has `?to=<code>` | `/invitations/rsvp/:code` | `guests.rsvp` | **yes** — seats, catering, check-in |
| no code | `/invitations/public/:slug/wishes` | a `wishes` row with no message | no — self-declared |

Four things follow, and each is load-bearing:

- **The code-less path asks for a name and carries a honeypot.** It is the request with
  nothing unguessable in front of it, so it takes the wishes wall's guards — that is
  the whole reason it reuses that endpoint rather than getting one of its own.
- **Party size and the door QR stay hidden there.** There are no `seats` to clamp a
  number against, and no code to encode. Note the suppression cannot be a one-off
  `hidden = true`: `setChoice` recomputes party-size visibility on every click, so it
  reads a flag held for the whole render.
- **`attendingHeads` never moves.** `rsvpTotals()` reads `guests` and only `guests`. An
  unauthenticated form that could change a catered number is the thing the two tables
  exist to prevent.
- **An unknown code is indistinguishable from no code**, because `renderPublicProject`
  stamps `data-guest-code` only for a guest that actually resolved. A forwarded or stale
  link therefore degrades to the public form, not to a dead end — and it cannot be used
  to discover which codes are real.

`allowPublicRsvp` (default on) turns the path off for a host running a strict list, which
restores the old *"open this from your personal link"* notice.

## Message templates: one dialect, not two

`{{ path }}` where `path` is **the same path a designer binds on the canvas**:
`{{guest.values.name}}`, `{{content.values.brideName}}`, `{{invitation.url}}`.

The friendlier `{{name}}` was rejected: it would mean two things called "the
variable for the guest's name" that resolve differently, and a support answer that
begins "it depends where you are". Nobody types the long form — the composer
inserts from a picker built with `messageTokens(projectData)`, which reads the
designer's own labels via `readContentFields`, so a field added to a template
appears in the composer with no further wiring.

**An unresolvable token renders empty, never literal** — the same rule content
fields follow, and sharper here: a leaked `{{brideName}}` in a message already
delivered to three hundred phones cannot be taken back.

## Four traps, and what was done about them

### 1. `ON DELETE SET NULL` + `required` (already shipped six times here)

Payload emits `SET NULL` for every relationship, so a **required** `invitation`
would make any invitation with guests permanently undeletable. So the column is
nullable, the requirement is enforced in `attachGuestTeam`, and
`deleteInvitationGuests` removes the rows first.

It is a `beforeDelete` hook, **not** `afterDelete` — by the time an `afterDelete`
ran, the database would already have nulled `guests.invitation`, the `where` would
match nothing, and every guest of the deleted invitation would be stranded in the
table still holding names and phone numbers. `guests.int.spec.ts` asserts both
halves: the delete succeeds, *and* the rows are gone.

### 2. GrapesJS parses an HTML-string `components` with `DOMParser`

A block whose `components` is an HTML string renders fine in the editor and
**500s on the published page** — but only once the block is actually placed,
because nothing parses a type that is never instantiated. `DOMParser` does not
exist in Node.

Both runtime blocks therefore declare their markup as **component definitions**.
The cover block was converted after the fact: it had shipped as an HTML string
and was a guaranteed 500 the day anybody published a page with a cover on it.
`cover-block.e2e.spec.ts` exists solely to keep that from coming back, and its
first assertion is the unglamorous one — *the page returns 200*.

### 2b. `[data-env]` is absent in the editor, and defaulting it to production breaks both blocks

`renderPublicProject` stamps `data-env` for preview and production only, so its
absence means the editor canvas. Both scripts defaulted the missing value to
`"production"`, and that single default caused two separate, invisible defects:

- **RSVP:** the canvas has no guest code, so the block took the branch a
  plain-link visitor takes — which at the time hid the form entirely, so *nothing
  in it could be selected or styled*. (That branch now shows a public form, but the
  default was still wrong: the canvas is not a rendered page.)
- **Cover:** `allowForceOpen = !isProduction && !isPreview` was always false, so
  the "hold open" trait did nothing and a designer could never open the cover to
  style what sits underneath it. Fixed twice over: the default is `"editor"`, and
  the trait is now read *inside* the editor branch rather than ANDed against an env
  test — editor-only by construction, not by a boolean somebody can get wrong.

Missing `[data-env]` now means `"editor"` in both.

### 2c. Editor state has to be reachable from the parent's properties

A state that only exists once a real guest opens a real link is a state nobody
can style. The RSVP block takes a `previewState` trait — *form / already answered /
just submitted / no personal link (public form) / no personal link (answering off)*
— and paints exactly one of them on the canvas, offline, with no listeners and no
writes. The cover's
`forceOpen` is the same idea, relabelled *"Preview: show cover on canvas"* rather
than renamed, because the prop is already stored on existing components.

The cover also shows why this has to be a *separate* trait rather than a preview of
the production one. Its `initialValue` used to drive both surfaces, and it defaults
to open — so a freshly dropped cover pinned itself over the whole frame and could
not be dismissed, because every `script-props` change re-ran the script and
re-asserted it. **A production default is not an authoring default**, and a block
whose runtime state hides the page needs the two decided independently.

Both are **editor-only by construction**: the branch that reads them returns
before any of the runtime code, so no property on a block can change what a guest
sees. The QR uses a real image of a made-up code (`/i/contoh/qr/contohkode`,
a stateless route) rather than a grey box — a placeholder you cannot judge for
size and contrast is not a placeholder worth having.

One wrinkle worth remembering: the GrapesJS canvas iframe has no `src`, so its
document URL is `about:blank` and **relative image URLs resolve to nothing**. The
scripts fall back to the parent window's origin, which is also correct in preview
and production where `win.parent === win`.

### 3. A string relationship id fails validation, but only on write

`useParams` hands back `"2793"`, and Payload rejects it for a numeric-id
relationship with *"invalid relationships: 2793 0"* — a 400 that names the right
value and gives no clue that its **type** is the problem. Reads are unaffected,
because a filter is a query rather than a validated write. So the list loads and
only creating fails. Coerced once at the panel boundary (`invitationRef`).

### 4. Cookie auth needs an `Origin` header

Payload's `csrf` allowlist refuses cookie authentication outright when the request
carries no matching `Origin`: the login succeeds, the cookie is stored, and every
call after it returns `user: null`. A browser sets it; `request.newContext()` does
not. This bit the E2E setup and is documented in `global-setup.ts`.

## The endpoints

Anonymous ones follow `public-doc-handler.ts`'s rules — `overrideAccess: true`
with the published check *as* the access rule, a hand-written response whitelist,
and a uniform 404 for every kind of miss.

| Route | Auth | Notes |
|---|---|---|
| `GET /invitations/public/:slug/guest/:code` | none | Mounted **above** `/public/:slug`; records `openedAt`, throttled to 5 min |
| `POST /invitations/rsvp/:code` | none | The system's first anonymous write. Clamps `partySize` to `seats` rather than rejecting |
| `POST /invitations/guests/bulk` | seated member | Measures the batch against the cap **once**, so it is all-or-nothing |
| `POST /invitations/:id/checkin-code` | seated member | Gated on `guestCheckin`; rotating revokes |
| `GET \| POST /invitations/checkin/:code` | the code itself | Totals only, never the list. The scan is **idempotent** |

### The accepted risk, stated

Whoever holds a guest's link can read that guest's name and answer on their
behalf. That is the same capability model as `teams.joinCode`, it is what makes
RSVP work without a login, and it is on the public security page rather than only
here.

### Rate limiting, stated honestly

`utils/rate-limit.ts` is an in-memory sliding window: **per-process, reset on
deploy**. The real control is the ~59-bit code — you cannot find a valid one by
trying. The limiter stops someone who already holds a link from turning it into a
write per millisecond. The security page and the ISO roadmap both say this
plainly rather than implying more.

## Check-in runs on a link, not an account

The people scanning at a wedding are two relatives and a friend working for three
hours on their own phones. An account each would mean adding them to the team —
consuming a **paid seat** and handing them write access to the design.

- The entitlement is checked **at mint time only**. A plan lapsing on the morning
  of the event must not take the door down; revocation is explicit (rotate).
- The scanner's **manual code box is the contract, not the fallback**:
  `BarcodeDetector` is not in every browser, cameras need HTTPS and a permission
  prompt, and venues are dark. It is also what makes the door testable without
  faking a camera device.
- A repeat scan returns the original arrival time as *information*. A red screen
  at a door makes an usher turn a real guest away — and idempotency is also what
  would make an offline retry queue cheap to add. **Offline is not built.**

## Where things are

- **Collection:** `apps/api/src/collections/Guests/{index,access,hooks,code,messages}.ts`
- **Endpoints:** `Guests/endpoints/{guest-public,guests-bulk,checkin}.ts`, mounted on `Invitations/index.ts`
- **Quota + limiter:** `apps/api/src/utils/{quota-hooks,rate-limit}.ts`
- **Pure modules:** `packages/editor/src/{guest-fields,guest-message,data-sources/reserved}.ts`
- **Panel:** `apps/web/components/pages/panel/guests/` (a third tab on `invitations/edit/[id]`)
- **Public:** `app/(public)/i/[slug]/page.tsx`, `.../qr/[code]/route.ts`, `app/(public)/checkin/[code]/`
- **Editor block:** `apps/web/components/pages/editor/plugins/rsvp-block.tsx`

## Tests

```bash
pnpm --filter api test:int        # guests, rsvp-public, checkin (+ the rest)
pnpm --filter @repo/editor test   # guest-fields, guest-message
pnpm --filter web test:e2e        # five journeys, real browser
```

## Not built, deliberately

- **Email.** There is still no mail transport in the codebase. (In-app notifications
  now exist — see [features/notifications.md](./notifications.md) — but they reach the
  *host*, not their guests, and nothing is emailed to anyone.) Adding one is a provider,
  a sending domain, DKIM, bounce handling and a retry queue.
- **A notification per RSVP.** Deliberately not wired even now that the channel exists:
  one row per recipient per event means a 300-guest list would write 300 × N rows and
  produce a bell nobody reads. That wants a digest, and a digest wants a scheduler.
- **Automated WhatsApp.** Needs Meta business verification and approved templates;
  unofficial gateways risk number bans. The delivery layer is the seam if it ever
  lands.
- **Offline check-in.** The idempotent endpoint is the groundwork.
- **Repeatable content fields.** Shipped, and unrelated to this work
  ([content-fields.md](./content-fields.md#repeatable-fields)). Note that a
  repeater's rows resolve to `{{…}}` message tokens as nothing — an array has
  nowhere to go in a WhatsApp message, so `messageTokens` does not offer one.
