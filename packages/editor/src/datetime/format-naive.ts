/**
 * Printing a content-field date, once, in one direction.
 *
 * ## The problem this closes
 *
 * Nothing in the product formatted a bound date, so one reached a guest verbatim.
 * Two places shipped it: the Agenda block's `startAt` column published
 * `2026-11-14T09:00` as the time of a wedding event, and the seeded hero fragment
 * did the same with `eventDate`.
 *
 * The fix is per **binding**, not per field, and that is the whole point of the
 * feature: one field the customer fills in once renders as a big `17` in the
 * cover, as `Sabtu, 17 Januari 2027` in the details, and as `17.01.2027` in the
 * footer. See [ADR 0034].
 *
 * ## ⚠️ This is the sibling of `naive-datetime.ts`, not a replacement for it
 *
 * The two answer different questions and **must not be merged**:
 *
 * | | question | needs the offset? |
 * |---|---|---|
 * | `naive-datetime.ts` | *when* is this, as an instant? | **yes** — a countdown and a calendar entry are meaningless without it |
 * | this module | how does this *read*? | **no** |
 *
 * Formatting a wall-clock string is pure string→string. `"2026-11-14"` prints as
 * 14 November because the string says 14, and for no other reason. Threading
 * `utcOffset` in here — the obvious-looking move, since [ADR 0013] made it a trait
 * on every date-consuming block — would convert to an instant and back, and a
 * conversion that lands on the wrong side of midnight prints the wrong **day**.
 * That is a worse bug than the one this fixes, and it is invisible for the eleven
 * hours a day it happens not to bite.
 *
 * So: parse the digits, print the digits. No `Date` arithmetic on the value.
 *
 * ## Why `Intl` is allowed here when `naive-datetime.ts` says it is not
 *
 * That warning is about a component's **`script`**, which is serialized through
 * `Function.prototype.toString()` and evaluated in whatever browser opens the
 * invitation. This module runs in ordinary module scope — the editor's own bundle,
 * and Node during the headless render — so it has the full standard library.
 * Verified inside the deployment image (`apps/web/Dockerfile` → `node:20-alpine`):
 * `process.config.variables.icu_small` is `false` and `id` resolves to real
 * Indonesian month names. `format-naive.test.ts` pins `Januari` and `Minggu`, so a
 * small-ICU build fails the suite rather than silently publishing English.
 */

/**
 * The parts as a UTC instant, **for name lookup only**.
 *
 * `Intl` needs a `Date`, and this is the one safe way to give it one: build the
 * instant in UTC and read it back in UTC, so the trip is a no-op. Any other
 * combination reintroduces the offset bug this module exists to avoid.
 *
 * Deliberately not exported. Nothing outside should be holding a `Date` made from
 * a wall-clock reading — that is `naiveToEpoch`'s job, with an offset.
 */
const asUtc = (parts: NaiveParts): Date =>
  new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ),
  );

/** A wall-clock reading, with no zone and no instant behind it. */
export type NaiveParts = {
  year: number;
  /** 1–12, **not** `Date`'s 0–11. Off-by-one here prints the wrong month. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/**
 * `"2026-11-14"` or `"2026-11-14T09:00"` → its parts, or `null`.
 *
 * Total, and `null` rather than a throw or a guess for anything unusable: a
 * customer who has not filled the date in yet is a normal state, which is the same
 * argument `naiveToEpoch` makes for returning `NaN`.
 *
 * ⚠️ **Never `new Date(raw)`.** That is the entire ambiguity [ADR 0013] documents —
 * a date-only string parses as UTC while a datetime string parses as viewer-local,
 * so the two disagree with each other. A regex cannot disagree with anything.
 *
 * Range-checked **against the calendar**, not just against 12 and 31 — so
 * `"2026-13-40"` and `"2026-02-30"` are both `null` rather than silently rolling
 * forward the way `Date` would. The second is the one that hid: it rolled into
 * March and only the *name* tokens showed it.
 */
const NAIVE = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/;

export const parseNaive = (raw: unknown): NaiveParts | null => {
  if (typeof raw !== "string") return null;
  const match = NAIVE.exec(raw);
  if (!match) return null;

  const parts: NaiveParts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4] ?? 0),
    minute: Number(match[5] ?? 0),
    second: Number(match[6] ?? 0),
  };

  if (parts.month < 1 || parts.month > 12) return null;
  if (parts.day < 1 || parts.day > 31) return null;
  if (parts.hour > 23 || parts.minute > 59 || parts.second > 59) return null;

  /**
   * ⚠️ **The `<= 31` check above is not enough, and the gap was invisible in the
   * one token anyone tests with.**
   *
   * `2026-02-30` passed it, and then `named()` formats `Date.UTC(2026, 1, 30)` —
   * which *is* 2 March. So `dddd, D MMMM YYYY` printed `Senin, 30 Maret 2026`:
   * the day number taken from the string, the month and weekday names taken from
   * a different month. `DD` alone looked perfectly fine, which is why it survived.
   *
   * Asking the calendar is the only honest month-length check — 30 days in some
   * months, 28 or 29 in February depending on the year, and no lookup table gets
   * the leap rule right for less code than this.
   */
  if (asUtc(parts).getUTCDate() !== parts.day) return null;

  return parts;
};

/**
 * Cached, because a repeat renders one formatter call per row per token and
 * `Intl.DateTimeFormat` construction is the expensive part. Keyed on locale plus
 * options, and unbounded — the key space is the handful of locales and four option
 * shapes this module ever asks for.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

const named = (
  parts: NaiveParts,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string => {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat(locale, {
        ...options,
        timeZone: "UTC",
      });
    } catch {
      // An invalid locale tag throws `RangeError`. A designer typing one should
      // see English, not a blank invitation.
      formatter = new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" });
    }
    formatters.set(key, formatter);
  }
  return formatter.format(asUtc(parts));
};

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * The token vocabulary, dayjs-spelled because that is what the ask named and what
 * anyone who has formatted a date before already knows.
 *
 * Ordered **longest-first** and matched by a single alternation, which is what
 * stops `MMMM` being read as `MM` + `MM`. `rotation.ts` learned the same lesson
 * the hard way with `grad` and `rad`.
 */
const TOKENS: Record<
  string,
  (parts: NaiveParts, locale: string) => string
> = {
  YYYY: (p) => String(p.year),
  YY: (p) => pad(p.year % 100),
  MMMM: (p, l) => named(p, l, { month: "long" }),
  MMM: (p, l) => named(p, l, { month: "short" }),
  MM: (p) => pad(p.month),
  M: (p) => String(p.month),
  DD: (p) => pad(p.day),
  D: (p) => String(p.day),
  dddd: (p, l) => named(p, l, { weekday: "long" }),
  ddd: (p, l) => named(p, l, { weekday: "short" }),
  HH: (p) => pad(p.hour),
  H: (p) => String(p.hour),
  hh: (p) => pad(p.hour % 12 || 12),
  h: (p) => String(p.hour % 12 || 12),
  mm: (p) => pad(p.minute),
  m: (p) => String(p.minute),
  ss: (p) => pad(p.second),
  s: (p) => String(p.second),
  A: (p) => (p.hour < 12 ? "AM" : "PM"),
  a: (p) => (p.hour < 12 ? "am" : "pm"),
};

/**
 * `[literal]` first, so `[at]` survives instead of printing "1t" — `a` is a token.
 * Then the tokens, longest-first.
 */
const PATTERN = new RegExp(
  `\\[([^\\]]*)\\]|(${Object.keys(TOKENS)
    .sort((a, b) => b.length - a.length)
    .join("|")})`,
  "g",
);

/**
 * Parts + pattern → the string a guest reads.
 *
 * Anything that is not a token or a `[literal]` passes through verbatim — so
 * separators, digits and punctuation need no escaping.
 *
 * ⚠️ **Words do.** `a`, `s`, `m`, `h`, `D`, `M` and `Y` are all tokens, so a bare
 * `pada` renders `pamdam` and `Januari` renders `Jamnuamri`. An earlier version of
 * this note said "Indonesian connecting words need no escaping" and then said the
 * opposite in the same sentence; the second half was the true one. Any literal
 * word must be bracketed: `[pada] D MMMM`, `[pukul] HH.mm`.
 *
 * `DATE_FORMAT_PRESETS` contains no bare words, so the presets are safe — but the
 * custom-pattern box is exactly where someone types one, and the picker's preview
 * shows the garbled result rather than hiding it, which is the intended feedback.
 */
export const formatNaive = (
  parts: NaiveParts,
  pattern: string,
  locale: string,
): string =>
  pattern.replace(PATTERN, (_match, literal: string | undefined, token: string | undefined) =>
    literal !== undefined ? literal : TOKENS[token!]!(parts, locale),
  );

/**
 * What a binding stores to say how its value should read.
 *
 * `kind` is the **seam**, and the reason this is an object rather than two flat
 * keys: a number or currency formatter is a later `kind`, not another schema
 * change. Nothing today writes anything but `"date"`.
 */
export type ValueFormatSpec = {
  kind: "date";
  /** A dayjs-style pattern. */
  pattern: string;
  /** A BCP 47 tag. Defaults to Indonesian, the market this product serves. */
  locale?: string;
};

/** The default when a spec omits one. */
export const DEFAULT_FORMAT_LOCALE = "id";

/** Narrows an unknown value read off a stored resolver. */
export const isValueFormatSpec = (value: unknown): value is ValueFormatSpec => {
  if (!value || typeof value !== "object") return false;
  const spec = value as Record<string, unknown>;
  return spec.kind === "date" && typeof spec.pattern === "string" && !!spec.pattern;
};

/**
 * The one entry point: a resolved value and a spec → what to display.
 *
 * ## The two fallbacks, and why they differ
 *
 * **Empty renders empty.** A field the customer has not filled in shows nothing,
 * because that is what an unanswered field means everywhere else in the product
 * (`content-fields.md`: "unresolvable paths render empty, never literal").
 *
 * **Unparseable renders raw.** A value that exists but is not a date falls through
 * unchanged — `"next April"` prints `next April`. Visibly wrong, and therefore
 * fixable. The alternative was blanking it, and a date that silently disappears
 * from a wedding invitation is the failure nobody catches until a guest asks.
 *
 * Non-string input also falls through untouched: a resolver that has not resolved
 * yet is not this function's problem to paper over.
 */
export const formatBoundValue = (
  value: unknown,
  spec: unknown,
): unknown => {
  if (!isValueFormatSpec(spec)) return value;
  if (typeof value !== "string" || !value.trim()) return value;

  const parts = parseNaive(value);
  if (!parts) return value;

  return formatNaive(parts, spec.pattern, spec.locale || DEFAULT_FORMAT_LOCALE);
};

/**
 * The same thing, narrowed to `string` for the two display seams.
 *
 * `formatBoundValue` is deliberately `unknown → unknown` so it can pass a
 * not-yet-resolved resolver object straight through. The canvas writes `innerHTML`
 * and the publish path returns a string, and neither has anywhere to put a
 * non-string — so they use this and keep the original on anything odd.
 */
export const formatDisplayText = (value: string, spec: unknown): string => {
  const formatted = formatBoundValue(value, spec);
  return typeof formatted === "string" ? formatted : value;
};

/**
 * The key a binding's format is stored under, on the resolver itself.
 *
 * `srg`-prefixed because GrapesJS owns the bare namespace and could add `format`
 * to `DataVariable` itself; a collision would be silent, since it stores unknown
 * keys without complaint. Exported so the writer (`use-content-binding.ts`) and
 * the readers (`plugins/ValueFormat`) cannot disagree about the spelling —
 * nothing in the library will warn if they do. See `docs/RISKS.md
 * {#srgformat-is-stored-not-honoured}`.
 */
export const FORMAT_RESOLVER_KEY = "srgFormat";

/**
 * What the picker offers, with a **Custom…** escape hatch beside it.
 *
 * Presets exist because `DD` versus `dd` versus `D` is a coin flip without a
 * preview, and a typo renders as literal text rather than failing. Each row in the
 * UI previews the *actual* bound value, so the choice is made by looking at the
 * answer rather than by knowing the vocabulary.
 *
 * `timeOnly` marks the ones that say nothing without a clock, so the picker can
 * hide them for a `date` field where they would all print `00.00`.
 */
export const DATE_FORMAT_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  pattern: string;
  timeOnly?: boolean;
}> = [
  { id: "day", label: "Day only", pattern: "DD" },
  { id: "day-month", label: "Day and month", pattern: "D MMMM" },
  { id: "long", label: "Long", pattern: "D MMMM YYYY" },
  { id: "weekday-long", label: "With weekday", pattern: "dddd, D MMMM YYYY" },
  { id: "short", label: "Short", pattern: "D MMM YYYY" },
  { id: "numeric", label: "Numeric", pattern: "DD.MM.YYYY" },
  { id: "month-year", label: "Month and year", pattern: "MMMM YYYY" },
  { id: "weekday", label: "Weekday only", pattern: "dddd" },
  { id: "time", label: "Time", pattern: "HH.mm", timeOnly: true },
  {
    id: "long-time",
    label: "Date and time",
    pattern: "dddd, D MMMM YYYY • HH.mm",
    timeOnly: true,
  },
];
