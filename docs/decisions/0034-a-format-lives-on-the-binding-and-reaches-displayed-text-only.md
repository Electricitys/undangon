# 0034 — A format lives on the binding, and reaches displayed text only

- **Status:** Accepted
- **Date:** 2026-08-21
- **Complements** [ADR 0013](./0013-naive-dates-carry-an-event-offset.md), and deliberately does
  **not** supersede it. That ADR turns a naive date into an *instant*; this one decides how it
  *reads*. Two questions, two modules, and one of them must never call the other.

## Context

Nothing in the product formatted a bound date, so a bound date reached a guest verbatim. Two places
shipped it:

- `plugins/Agenda/grapesjs-plugin.ts` — the `startAt` column published `2026-11-14T09:00` as the
  time of the akad.
- `apps/api/src/seeds/blocks.ts` — the seeded hero fragment, the first block a new template gets,
  did the same with `eventDate`.

A `date` / `datetime` content field stores a naive string (`coerceContentDefault` explains why: the
customer's `<input type="date">` and the form's `z.string()` both want that shape, and a real `Date`
survives neither JSON nor the form). That is the right thing to *store*. It is not the right thing
to show anybody.

## Decision

**The format is stored on the binding, and applied only where the value is displayed as text.**

### 1. Per binding, not per field

```ts
{ type: "data-variable",
  path: "content.values.eventDate",
  defaultValue: "",
  srgFormat: { kind: "date", pattern: "dddd, D MMMM YYYY", locale: "id" } }
```

This is the whole feature. One field the customer fills in once renders as a big `17` in the cover,
`Sabtu, 17 Januari 2027` in the details, and `17.01.2027` in the footer. A per-*field* format would
force a second, duplicate date field for every different rendering — and duplicate fields mean a
customer answering the same question twice.

Three facts make the storage work, all verified against `grapesjs@0.23.2`:

- `isDataResolverProps` checks `type` alone, so an unknown key never stops a resolver resolving.
- `DataVariable.toJSON` filters only keys whose value equals `defaults()`, and our key is
  deliberately not in that set — so it survives save and load.
- `getDataValue` rebuilds a four-key literal from its own attributes, so GrapesJS **stores the key
  and never acts on it**. Applying it is entirely ours.

Registering a new resolver *type* was not an option: `getDataResolverInstance` is a hardcoded switch
that `logWarning`s on anything else, and neither it nor `isDataResolverProps` is exported.

`kind` is the seam. A number or currency formatter is a later `kind`, not another schema change.

### 2. Applied at the `text` component type — displayed text only

`DataVariable.prototype.getDataValue` is the one funnel every resolved value passes through, so
patching it would be the whole feature in three lines. **Rejected, and the first reason is a
correctness bug, not an inconvenience:**

- **It would break the countdown and the calendar links.** `plugins/Countdown` binds the *same*
  `eventDate` into a `data-target-at` attribute and parses it with `naiveToEpoch`;
  `plugins/Agenda` does the same with `data-agenda-at`. Handing those `Sabtu, 17 Januari 2027`
  makes `naiveToEpoch` return `NaN`, and both blocks fall into their "unset" state on every
  published invitation — while the visible date looks perfect. Formatting must reach **displayed
  text only**, and that distinction does not exist at the resolver.
- **`DataVariable` is not a runtime export.** It is a type in `index.d.ts`; the bundle exports
  `default`, `grapesjs`, `usePlugin`. Reaching the prototype means digging a live resolver out of a
  `private` watcher field and mutating a shared module once per `grapesjs.init` — which
  `renderProjectData` calls once per request, so idempotency would become load-bearing.

So `plugins/ValueFormat` extends the `text` type, the seam this repo already uses twice
(`plugins/DataSources` overrides image's `updateSrc`; `plugins/Link` and `plugins/VideoEmbed`
override `getAttrToHTML`). Two overrides, because the canvas and the page read `content`
differently: `ComponentView.updateContent` for the canvas, `Component.getInnerHTML` for the page.
Headless builds no views, so only the second runs at publish; the canvas never calls `toHTML`.

`src`, `href` and style bindings therefore get no formatting. That is correct — none of them
displays a date to a reader.

### 3. Formatting needs no offset, and must not have one

`format-naive.ts` parses the digits with a regex and prints the digits. It never constructs a `Date`
from the value.

Threading [ADR 0013]'s `utcOffset` in here is the obvious-looking move and it is wrong: converting
to an instant and back prints the wrong **day** whenever the conversion lands on the far side of
midnight. `"2026-11-14"` is 14 November because the string says 14, and for no other reason. `Intl`
is used for month and weekday *names* only, via `Date.UTC(…)` read back in `timeZone: "UTC"` so the
round trip is a no-op.

`Intl` is allowed here even though ADR 0013 warns against it, because that warning is about a
component's serialized `script` — evaluated in whatever browser opens the invitation, with no module
scope. This runs in the editor's bundle and in Node. Verified inside the deployment image
(`node:20-alpine`): `icu_small: false`, and `id` yields real Indonesian names.
`format-naive.test.ts` pins `Januari` and `Minggu`, so a small-ICU build fails the suite rather than
silently publishing English onto an Indonesian invitation.

### 4. Server-rendered in a locale the designer picks

A guest's browser locale was considered and is not reachable: `renderProjectData` emits static HTML
on the server and `app/(public)/i/[slug]/page.tsx` sets `revalidate = 120`, so one render is cached
and served to many guests — reading `Accept-Language` would hand one guest another's locale out of
the cache. A client-side reformat is possible (the cover and RSVP blocks already ship scripts) but
costs a reflow mid-load on positioned elements where `17` and `Sabtu, 17 Januari 2027` are wildly
different widths, and the designer could never preview what any guest sees.

So the designer picks, defaulting to `id`, and the canvas shows exactly what ships.

### 5. Empty renders empty; unparseable renders raw

An unanswered field shows nothing, which is what it means everywhere else in the product. A value
that exists but is not a date falls through unchanged — `next April` prints `next April`. Visibly
wrong, and therefore fixable. Blanking it was the alternative, and a date that silently disappears
from a wedding invitation is the failure nobody catches until a guest asks.

## Consequences

- **Two shipped bugs are fixed**, and both were fixed *as bindings* rather than as hardcoded
  strings, so a designer can change either afterwards from the Trait Manager.
- **The picker previews the real value.** `DD` versus `D` versus `dd` is a coin flip without one, and
  a typo in a pattern renders as literal text rather than failing — so a designer would ship
  `Dd MMMM` and never know.
- **The write side is gated to `content`.** `setFormat` refuses any other trait, so nothing writes a
  format onto a script-consumed attribute in the first place. `plugins/ValueFormat` cannot reach an
  attribute either; the two guards fail differently on purpose.
- **A key GrapesJS stores but ignores will not warn if misspelled.** `FORMAT_RESOLVER_KEY` is
  exported so the writer and the readers cannot disagree — see
  `docs/RISKS.md {#srgformat-is-stored-not-honoured}`.
- **Two plugins now call `addType("text", …)`**, and `addType` reassigns `compType.view` even when
  `view` is omitted. It is safe only because `extend` subclasses; both orders are asserted, because
  the plugin list is edited by hand.
- **The canvas needs its own repaint signal, because the value does not change.**
  `ComponentView` repaints text on `renderChildren` and `change:content`, and a format change writes
  a resolver whose resolved value is byte-identical — same date, different rendering — so
  `change:content` fires **zero** times. Measured after shipping: the model and the published page
  were correct and the canvas kept the old text, so picking a format looked completely inert.
  `plugins/ValueFormat` listens on `component:update:__data_values`, which is where the watchers keep
  their resolvers and therefore the thing that actually changes. It is gated on having a **binding**,
  not on having a **format** — guarding on the format would repaint when one is applied and stay
  silent when one is removed, so *Show the stored value* would look inert in turn.
  This is the third appearance of one trap; `docs/RISKS.md {#unchanged-value-no-event}` collects all
  three.
- **The custom-pattern box needed a focus fix that is invisible without a test.** Radix restores
  focus to the trigger on menu close, which blurred the autofocused input on the same tick and — via
  the blur commit — cleared the format. Focus is deferred a tick, and an untouched blur writes
  nothing.
- **No new dependency.** `dayjs` exists in `apps/web` but `packages/editor` has deliberately never
  had a date library, and the tokenizer is ~40 lines against `Intl`.

## Alternatives rejected

**A format on the field definition.** One place to look, and it cannot express the cover-and-footer
case at all without duplicate fields.

**A raw pattern input only.** Smallest to build, and unusable: no preview, and a typo is silent.

**Format at the resolver.** Covered above — it breaks two shipped blocks.

**Format on the write path** (store the formatted string in the record). Destroys the one-field
many-renderings property, and makes the customer's answer un-reformattable.

**A runtime script that localises client-side.** Deferred, not refused: the markup emits
`<time datetime="…">`, so an opt-in localiser remains possible with no schema change.
