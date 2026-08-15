# 0013 — A naive content-field date carries the event's own offset

- **Status:** Accepted
- **Date:** 2026-08-14
- **Source:** `packages/editor/src/datetime/naive-datetime.ts` ·
  [`../features/invitation-sections.md`](../features/invitation-sections.md)

## Context

A `date` or `datetime` content field stores a **naive string** — `"2026-11-14"` or
`"2026-11-14T09:00"`, with no offset. That is deliberate, and `coerceContentDefault` says why: the
customer's `<input type="date">` and the form's `z.string()` both want that shape, and a real
`Date` survives neither JSON nor the form.

Nothing consumed those values as *instants* until the countdown and the agenda's *Add to calendar*
needed to. Measured, `new Date(raw)` turns out not to be merely ambiguous but **inconsistently**
ambiguous — the two field types disagree with each other about which zone they meant:

| stored value | `new Date()` in London | `new Date()` in Jakarta |
|---|---|---|
| `"2026-11-14"` | `T00:00Z` | `T00:00Z` — parsed as **UTC** |
| `"2026-11-14T09:00"` | `T09:00Z` | `T02:00Z` — parsed as **viewer-local** |

So a date-only field is seven hours early for everybody on earth, and a datetime field is correct
only for a guest whose phone happens to be set to Indonesian time. The reader who breaks is the
relative abroad — which is exactly the reader a forwarded invitation link reaches.

There is also no event date on `invitations` and no `invitation` data source, so a content field
is the only place this value can live. `Intl` is not reliably reachable from a serialized script
across every browser an invitation gets opened in.

## Decision

**A naive string is stamped with the event's own UTC offset before parsing, and the offset is a
designer-facing trait defaulting to WIB.**

Not a hardcoded `+07:00`: Indonesia spans three zones, so that would put a Makassar wedding an
hour out for every Jakarta guest and a Jayapura one two hours out. Three fixed options cannot be
typo'd, and a trait makes the assumption visible in the panel instead of buried in a module.

A string that already carries an offset (or `Z`) is passed through untouched — it is already an
instant, and second-guessing it would be wrong.

`packages/editor/src/datetime/naive-datetime.ts` is the one implementation: `UTC_OFFSET_TRAIT`,
`naiveToEpoch(raw, offset)`, `toCalendarStamp(ms)`. Every date-consuming block mounts the same
trait, so two blocks on one page cannot disagree about what a stored date meant.

Two consequences accepted deliberately:

1. **Each block's `script` carries an inlined copy of `naiveToEpoch`.** A component `script` is
   serialized through `toString()` and evaluated with no module scope: no imports, no closures. The
   duplication is unavoidable. What makes it safe is that this module is the tested original — the
   table above is asserted under two `TZ` values — and each block's own tests assert its rendered
   behaviour against the same cases.
2. **`NaN` for anything unusable**, rather than a guess. Every caller has a "no date yet" state to
   fall into, and a blank date field on a real invitation is a normal state, not an error.

## Consequences

- **The countdown ships bound to `content.values.eventDate` through a custom attribute**, because
  a date is neither text nor an image and the bind picker writes only `content` and `src`. That
  works — and it is destroyed by one adjacent property. See below.
- **A node carrying an attribute resolver must put its classes in `classes`, never
  `attributes.class`.** Measured: `Component.initClasses` lifts `class` out of `attributes` with a
  plain `set('attributes', restAttr)` built from **already-evaluated** values, so the resolver
  watcher drops its listener and the binding is converted to a literal — and *that literal is what
  gets saved*, while the HTML still renders correctly. Every block written before this uses
  `attributes.class`, which is fine because none of them binds an attribute.
  `render/attribute-resolver.test.ts` pins the broken case on purpose, so a GrapesJS bump fails
  there rather than by silently un-binding a shipped block.
- **The countdown's interval is cleaned up by handle plus `isConnected`, not by a boolean.** A
  `__srgBound` flag would be wrong twice: the script *must* be allowed to re-run to pick up a
  changed offset, and the flag cannot see the case that actually leaks — `ComponentView.reset()`
  hands the script a brand-new element on every `script-props` change, orphaning the old element's
  timer. This is also why the cover block's `__srgDialog` pattern is not copied; it has the same
  hole, benign there only because a detached dialog fails its own `contains` check.
- **The finished state is real markup, not a message.** An invitation stays up for years, so "the
  event has passed" is the countdown's long-run state — the one it spends most of its life in.
- ***Add to calendar* emits a Google Calendar URL, not an `.ics`.** A `data:text/calendar` href
  cannot be top-level navigated in Chrome and opens a blank tab on iOS, and a well-formed `.ics`
  needs `UID`, `DTSTAMP` and CRLF by string concatenation inside a serialized script. An Apple
  Calendar user is the acknowledged gap; `data-agenda="calendar"` plus a future
  `calendarProvider` trait is the seam.
- **A wall-clock date, not an instant, is what a wedding actually has.** This decision makes the
  *reading* unambiguous; it does not make the stored value an instant, and nothing should start
  treating it as one. If an event date ever becomes a first-class `invitations` column, it should
  carry its offset explicitly rather than inherit a default.
- Pre-existing and untouched: `wishes-block.tsx` formats a date inside a serialized script with
  `toLocaleDateString`. Benign — it is a real ISO `createdAt` with an offset — but it is a third
  copy of "parse a date in a script" and worth pointing at this module in a follow-up.
