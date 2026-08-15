/**
 * Turning a content-field date into an instant, once, in one direction.
 *
 * ## The problem this closes
 *
 * A `date` or `datetime` content field stores a **naive string** — `"2026-11-14"` or
 * `"2026-11-14T09:00"`, with no offset. That is deliberate and `coerceContentDefault`
 * says why: the customer's `<input type="date">` and the form's `z.string()` both want
 * that shape, and a real `Date` survives neither JSON nor the form.
 *
 * The consequence is that `new Date(raw)` is not merely ambiguous, it is
 * *inconsistently* ambiguous — the two field types disagree with each other about
 * which zone they meant:
 *
 * | stored value | `new Date()` in London | `new Date()` in Jakarta |
 * |---|---|---|
 * | `"2026-11-14"` | `T00:00Z` | `T00:00Z` — parsed as **UTC** |
 * | `"2026-11-14T09:00"` | `T09:00Z` | `T02:00Z` — parsed as **viewer-local** |
 *
 * So a date-only field is seven hours early for everybody, and a datetime field is
 * correct only for a guest whose phone happens to be set to Indonesian time. The
 * reader that breaks is the relative abroad — which is precisely the reader a
 * forwarded invitation link reaches.
 *
 * ## The decision
 *
 * A naive string is **stamped with the event's own UTC offset** before parsing, and
 * that offset is a designer-facing trait rather than a constant. Indonesia spans
 * three zones, so a hardcoded `+07:00` would put a Makassar wedding an hour out for
 * every Jakarta guest and a Jayapura one two hours out. Three fixed options cannot be
 * typo'd, and putting it in the trait panel makes the assumption visible instead of
 * buried here.
 *
 * A string that already carries an offset (or `Z`) is passed through untouched — it
 * is already an instant, and second-guessing it would be wrong.
 *
 * ## Why blocks duplicate `naiveToEpoch` instead of importing it
 *
 * A component's `script` is serialized through `Function.prototype.toString()` and
 * evaluated in the page with no module scope: it has no imports and no closures. So
 * each block that needs this carries a short inlined copy, with a comment naming this
 * module. The duplication is real and unavoidable. What makes it safe is that this is
 * the tested original — the table above is asserted here under two `TZ` values — and
 * the blocks' own tests assert their rendered behaviour against the same cases.
 */

/**
 * Indonesia's three zones, as the values `Date` wants.
 *
 * Fixed offsets, not IANA names: none of these observes daylight saving, and a
 * serialized script cannot reach `Intl` reliably enough to resolve a zone name in
 * every browser an invitation gets opened in.
 */
export const UTC_OFFSETS = [
  { id: "+07:00", name: "WIB — Jakarta, Sumatra, Jawa (UTC+7)" },
  { id: "+08:00", name: "WITA — Bali, Makassar, Kalimantan (UTC+8)" },
  { id: "+09:00", name: "WIT — Maluku, Papua (UTC+9)" },
] as const;

export type UtcOffset = (typeof UTC_OFFSETS)[number]["id"];

/** WIB. Where most of the market's events are, so the least-surprising default. */
export const DEFAULT_UTC_OFFSET: UtcOffset = "+07:00";

/**
 * The trait every date-consuming block mounts, so two blocks on one page cannot
 * disagree about what a stored date meant.
 */
export const UTC_OFFSET_TRAIT = {
  type: "select",
  name: "utcOffset",
  label: "Zona waktu acara",
  changeProp: true,
  default: DEFAULT_UTC_OFFSET,
  // Spread into a fresh mutable array: GrapesJS types a trait's `options` as
  // `TraitOption[]`, and a readonly tuple is not assignable to it.
  options: [...UTC_OFFSETS],
};

/** Already an instant: ends in `Z` or `±HH:MM`. */
const HAS_OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * A content-field date string → epoch milliseconds, or `NaN`.
 *
 * `NaN` for anything unusable — empty, non-string, or unparseable — because every
 * caller has a "no date yet" state to fall into and none of them should be guessing.
 * An invitation with the date field left blank is a normal state, not an error.
 */
export const naiveToEpoch = (
  raw: unknown,
  offset: string = DEFAULT_UTC_OFFSET,
): number => {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return NaN;

  // Already absolute. Trust it.
  if (HAS_OFFSET.test(value)) return new Date(value).getTime();

  const [date, time = "00:00"] = value.split("T");
  if (!date) return NaN;

  // `datetime-local` gives "HH:MM"; a seconds-bearing value is left alone.
  const clock = time.length === 5 ? `${time}:00` : time;
  return new Date(`${date}T${clock}${offset}`).getTime();
};

/**
 * Epoch ms → `20261114T020000Z`, the only date format Google Calendar's
 * `action=TEMPLATE` URL accepts.
 *
 * Always UTC, which is why the offset had to be resolved first: the calendar entry
 * lands at the right instant in whatever zone the guest's calendar is set to.
 */
export const toCalendarStamp = (ms: number): string =>
  new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
