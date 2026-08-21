import { describe, expect, it } from "vitest";
import {
  DATE_FORMAT_PRESETS,
  formatBoundValue,
  formatNaive,
  isValueFormatSpec,
  parseNaive,
  type NaiveParts,
} from "./format-naive";

/**
 * Printing a naive content-field date.
 *
 * ## The one property that matters most
 *
 * **A wall-clock string prints the digits it contains, in every timezone.**
 * `"2026-11-14"` is 14 November in London, in Jakarta and in Honolulu, because
 * this module never converts it to an instant. Asserted the way
 * `naive-datetime.test.ts` does — with fixtures that cannot depend on the ambient
 * zone — rather than by juggling `TZ`, which vitest cannot change mid-process
 * anyway.
 *
 * The regression it guards is subtle and expensive: threading [ADR 0013]'s
 * `utcOffset` in here looks correct, and lands the printed *day* one off for part
 * of every day. See the module docblock.
 */

const parts = (raw: string): NaiveParts => {
  const value = parseNaive(raw);
  if (!value) throw new Error(`fixture does not parse: ${raw}`);
  return value;
};

/** A Saturday, deliberately — so a weekday token has something to be wrong about. */
const SATURDAY = "2027-01-16T09:05:07";

describe("parsing a naive date", () => {
  it("reads a date-only string", () => {
    expect(parseNaive("2026-11-14")).toEqual({
      year: 2026,
      month: 11,
      day: 14,
      hour: 0,
      minute: 0,
      second: 0,
    });
  });

  it("reads the datetime-local shape the inputs actually produce", () => {
    expect(parseNaive("2026-11-14T09:00")).toEqual({
      year: 2026,
      month: 11,
      day: 14,
      hour: 9,
      minute: 0,
      second: 0,
    });
  });

  it("reads seconds when they are there", () => {
    expect(parseNaive("2026-11-14T09:00:30")?.second).toBe(30);
  });

  it("accepts a space instead of T, which pasted values often have", () => {
    expect(parseNaive("2026-11-14 09:00")?.hour).toBe(9);
  });

  it("tolerates a trailing offset by ignoring it", () => {
    // Not this module's business — the digits are the wall clock either way, and
    // `naiveToEpoch` is what cares about the offset.
    expect(parseNaive("2026-11-14T09:00+07:00")?.hour).toBe(9);
  });

  it("refuses anything unusable rather than guessing", () => {
    ["", "   ", "next April", "14/11/2026", "2026", "2026-11", null, undefined, 42, {}].forEach(
      (raw) => expect(parseNaive(raw)).toBeNull(),
    );
  });

  it("range-checks against the calendar, not just against 12 and 31", () => {
    /**
     * ⚠️ `2026-02-30` used to parse. `day <= 31` accepted it, and then the name
     * tokens were formatted from `Date.UTC(2026, 1, 30)` — which is 2 March. So
     * `dddd, D MMMM YYYY` printed `Senin, 30 Maret 2026`: the day from the string,
     * the month and weekday from a *different month*. `DD` alone looked correct,
     * which is exactly why it survived.
     */
    expect(parseNaive("2026-02-30")).toBeNull();
    expect(parseNaive("2026-04-31")).toBeNull();
    expect(parseNaive("2026-06-31")).toBeNull();
    // 2026 is not a leap year; 2028 is.
    expect(parseNaive("2026-02-29")).toBeNull();
    expect(parseNaive("2028-02-29")).not.toBeNull();
    // And every real month-end still parses.
    expect(parseNaive("2026-01-31")).not.toBeNull();
    expect(parseNaive("2026-04-30")).not.toBeNull();
    expect(parseNaive("2026-02-28")).not.toBeNull();
  });

  it("range-checks instead of rolling over the way Date does", () => {
    // `new Date("2026-13-01")` is invalid but `new Date(2026, 12, 1)` is January
    // 2027. A silent year change on somebody's invitation is not acceptable.
    expect(parseNaive("2026-13-01")).toBeNull();
    expect(parseNaive("2026-11-32")).toBeNull();
    expect(parseNaive("2026-11-14T24:00")).toBeNull();
    expect(parseNaive("2026-11-14T09:60")).toBeNull();
  });
});

describe("the tokens", () => {
  it("renders every one of them", () => {
    const p = parts(SATURDAY);

    expect(formatNaive(p, "YYYY", "en")).toBe("2027");
    expect(formatNaive(p, "YY", "en")).toBe("27");
    expect(formatNaive(p, "MMMM", "en")).toBe("January");
    expect(formatNaive(p, "MMM", "en")).toBe("Jan");
    expect(formatNaive(p, "MM", "en")).toBe("01");
    expect(formatNaive(p, "M", "en")).toBe("1");
    expect(formatNaive(p, "DD", "en")).toBe("16");
    expect(formatNaive(p, "D", "en")).toBe("16");
    expect(formatNaive(p, "dddd", "en")).toBe("Saturday");
    expect(formatNaive(p, "ddd", "en")).toBe("Sat");
    expect(formatNaive(p, "HH", "en")).toBe("09");
    expect(formatNaive(p, "H", "en")).toBe("9");
    expect(formatNaive(p, "mm", "en")).toBe("05");
    expect(formatNaive(p, "m", "en")).toBe("5");
    expect(formatNaive(p, "ss", "en")).toBe("07");
    expect(formatNaive(p, "s", "en")).toBe("7");
  });

  it("gets 12-hour and the meridiem right at both ends", () => {
    expect(formatNaive(parts("2027-01-16T00:30"), "hh:mm A", "en")).toBe("12:30 AM");
    expect(formatNaive(parts("2027-01-16T12:30"), "h:mm a", "en")).toBe("12:30 pm");
    expect(formatNaive(parts("2027-01-16T13:05"), "h.mm a", "en")).toBe("1.05 pm");
  });

  it("matches longest-first, so MMMM is not two MMs", () => {
    // The `grad`-before-`rad` lesson from `rotation.ts`, in a different alphabet.
    expect(formatNaive(parts("2027-01-16"), "MMMM", "en")).toBe("January");
    expect(formatNaive(parts("2027-01-16"), "MMM", "en")).toBe("Jan");
    expect(formatNaive(parts("2027-01-16"), "dddd", "en")).toBe("Saturday");
  });

  it("passes separators and ordinary words through", () => {
    expect(formatNaive(parts("2027-01-16"), "DD.MM.YYYY", "en")).toBe("16.01.2027");
    expect(formatNaive(parts("2027-01-16"), "D/M/YY", "en")).toBe("16/1/27");
  });

  it("keeps a [literal] intact, including letters that are tokens", () => {
    // `a` is the meridiem token, so an unescaped "at" would print "1t".
    expect(formatNaive(parts(SATURDAY), "D MMMM [at] HH.mm", "en")).toBe(
      "16 January at 09.05",
    );
    expect(formatNaive(parts(SATURDAY), "[pukul] HH.mm", "id")).toBe("pukul 09.05");
    // An empty literal is legal and prints nothing.
    expect(formatNaive(parts(SATURDAY), "DD[]MM", "en")).toBe("1601");
  });
});

describe("locale", () => {
  /**
   * Pins Indonesian month and weekday names. This is also the small-ICU canary:
   * a Node built with `--with-intl=small-icu` answers in English, and this test is
   * what makes that fail loudly rather than publishing an English date onto an
   * Indonesian invitation. Verified present in the deployment image
   * (`node:20-alpine`, `icu_small: false`).
   */
  it("renders Indonesian names", () => {
    const p = parts("2027-01-17");

    expect(formatNaive(p, "MMMM", "id")).toBe("Januari");
    expect(formatNaive(p, "dddd", "id")).toBe("Minggu");
    expect(formatNaive(p, "dddd, D MMMM YYYY", "id")).toBe("Minggu, 17 Januari 2027");
  });

  it("renders all twelve Indonesian months", () => {
    const months = Array.from({ length: 12 }, (_, i) =>
      formatNaive(parts(`2027-${String(i + 1).padStart(2, "0")}-01`), "MMMM", "id"),
    );

    expect(months).toEqual([
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ]);
  });

  it("falls back to English on a locale tag that does not exist", () => {
    // `Intl.DateTimeFormat` throws RangeError on a malformed tag. A designer who
    // fat-fingers one should see a date, not a blank element.
    expect(formatNaive(parts("2027-01-17"), "MMMM", "not a locale")).toBe("January");
  });
});

describe("timezone independence", () => {
  /**
   * The property the whole module exists for. A wall-clock reading has no zone, so
   * nothing here may consult one.
   */
  it("prints the day the string says, never a neighbouring one", () => {
    // Midnight and one-minute-to-midnight are where an offset conversion shows up:
    // stamped with +07:00 and read back in UTC, both slide to the previous day.
    expect(formatNaive(parts("2026-11-14"), "D MMMM YYYY", "en")).toBe("14 November 2026");
    expect(formatNaive(parts("2026-11-14T00:00"), "D MMMM", "en")).toBe("14 November");
    expect(formatNaive(parts("2026-11-14T23:59"), "D MMMM", "en")).toBe("14 November");
    expect(formatNaive(parts("2027-01-01T00:30"), "D MMMM YYYY", "en")).toBe("1 January 2027");
    expect(formatNaive(parts("2026-12-31T23:30"), "D MMMM YYYY", "en")).toBe("31 December 2026");
  });

  it("names the weekday of the stated date, not of an instant", () => {
    // 2027-01-16 is a Saturday. Shifted by any offset at midnight it becomes
    // Friday or Sunday, which is the visible form of the same bug.
    expect(formatNaive(parts("2027-01-16T00:00"), "dddd", "en")).toBe("Saturday");
    expect(formatNaive(parts("2027-01-16T23:59"), "dddd", "en")).toBe("Saturday");
  });
});

describe("the spec guard", () => {
  it("accepts a well-formed date spec", () => {
    expect(isValueFormatSpec({ kind: "date", pattern: "DD" })).toBe(true);
    expect(isValueFormatSpec({ kind: "date", pattern: "DD", locale: "id" })).toBe(true);
  });

  it("rejects everything else, including a future kind it does not implement", () => {
    [
      undefined, null, "DD", 1, {},
      { kind: "date" },
      { kind: "date", pattern: "" },
      { kind: "number", pattern: "0.00" },
      { pattern: "DD" },
    ].forEach((spec) => expect(isValueFormatSpec(spec)).toBe(false));
  });
});

describe("formatting a bound value", () => {
  const spec = { kind: "date" as const, pattern: "dddd, D MMMM YYYY", locale: "id" };

  it("formats what it can", () => {
    expect(formatBoundValue("2027-01-17", spec)).toBe("Minggu, 17 Januari 2027");
  });

  it("defaults to Indonesian when the spec names no locale", () => {
    expect(formatBoundValue("2027-01-17", { kind: "date", pattern: "MMMM" })).toBe(
      "Januari",
    );
  });

  it("leaves the value alone when there is no spec", () => {
    // The no-op path every binding that predates this feature takes.
    expect(formatBoundValue("2027-01-17", undefined)).toBe("2027-01-17");
    expect(formatBoundValue("2027-01-17", { kind: "number" })).toBe("2027-01-17");
  });

  it("renders empty as empty", () => {
    // An unanswered field shows nothing, which is what it means everywhere else.
    expect(formatBoundValue("", spec)).toBe("");
    expect(formatBoundValue("   ", spec)).toBe("   ");
  });

  it("passes junk through raw, so it is visible and gets fixed", () => {
    // Deliberate: a plausible-but-wrong date, or a silently blank one, is worse on
    // a wedding invitation than an obviously broken one.
    expect(formatBoundValue("next April", spec)).toBe("next April");
    expect(formatBoundValue("2026-13-40", spec)).toBe("2026-13-40");
  });

  it("passes a non-string through untouched", () => {
    // An unresolved resolver object is not this function's problem to paper over.
    const resolver = { type: "data-variable", path: "content.values.eventDate" };
    expect(formatBoundValue(resolver, spec)).toBe(resolver);
    expect(formatBoundValue(undefined, spec)).toBeUndefined();
  });

  it("gives one value two different readings, which is the point", () => {
    const raw = "2027-01-17T19:30";

    expect(formatBoundValue(raw, { kind: "date", pattern: "DD" })).toBe("17");
    expect(formatBoundValue(raw, { kind: "date", pattern: "dddd, D MMMM YYYY" })).toBe(
      "Minggu, 17 Januari 2027",
    );
    expect(formatBoundValue(raw, { kind: "date", pattern: "DD.MM.YYYY" })).toBe(
      "17.01.2027",
    );
    expect(formatBoundValue(raw, { kind: "date", pattern: "HH.mm" })).toBe("19.30");
  });
});

describe("the presets", () => {
  it("all parse and render", () => {
    const p = parts(SATURDAY);
    DATE_FORMAT_PRESETS.forEach((preset) => {
      expect(preset.pattern).toBeTruthy();
      expect(formatNaive(p, preset.pattern, "id")).toBeTruthy();
    });
  });

  it("has unique ids, since the picker keys on them", () => {
    const ids = DATE_FORMAT_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("marks the ones that say nothing without a clock", () => {
    // A `date` field has no time, so these would all print 00.00 — the picker
    // hides them rather than offering a row that is always midnight.
    const timed = DATE_FORMAT_PRESETS.filter((p) => p.timeOnly).map((p) => p.id);
    expect(timed).toEqual(["time", "long-time"]);
    DATE_FORMAT_PRESETS.filter((p) => !p.timeOnly).forEach((preset) => {
      expect(preset.pattern).not.toMatch(/[Hhms]/);
    });
  });
});
