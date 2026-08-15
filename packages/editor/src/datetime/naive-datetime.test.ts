import { describe, expect, it } from "vitest";
import {
  DEFAULT_UTC_OFFSET,
  naiveToEpoch,
  toCalendarStamp,
  UTC_OFFSETS,
  UTC_OFFSET_TRAIT,
} from "./naive-datetime";

/**
 * The whole value of this module is that its answer does not depend on where the
 * guest is standing. So the tests are written as absolute instants — `Date.UTC(...)`
 * — never as locally-formatted strings, which would make them pass on the machine
 * that wrote them and fail in CI.
 *
 * `at(...)` is the fixture: what the *correct* instant is, stated in UTC.
 */
const at = (
  y: number,
  m: number,
  d: number,
  h = 0,
  min = 0,
): number => Date.UTC(y, m - 1, d, h, min, 0, 0);

describe("naiveToEpoch", () => {
  describe("the ambiguity it exists to close", () => {
    it("reads a date-only value as midnight in the event's zone, not midnight UTC", () => {
      // `new Date("2026-11-14")` is midnight **UTC**, i.e. 07:00 WIB — so a bare
      // `new Date()` puts a Jakarta event seven hours early for everybody on earth.
      expect(naiveToEpoch("2026-11-14", "+07:00")).toBe(at(2026, 11, 13, 17, 0));
      expect(naiveToEpoch("2026-11-14", "+07:00")).not.toBe(at(2026, 11, 14, 0, 0));
    });

    it("reads a datetime value in the event's zone, not the viewer's", () => {
      // `new Date("2026-11-14T09:00")` is 09:00 **local** — correct only for a guest
      // whose phone is set to Indonesian time, and wrong for the relative abroad who
      // is exactly who a forwarded link reaches.
      expect(naiveToEpoch("2026-11-14T09:00", "+07:00")).toBe(at(2026, 11, 14, 2, 0));
    });

    it("gives the same instant regardless of where it is evaluated", () => {
      // The property that matters, stated directly: the result is a function of the
      // stored string and the event's offset, and of nothing else.
      const expected = at(2026, 11, 14, 2, 0);
      expect(naiveToEpoch("2026-11-14T09:00", "+07:00")).toBe(expected);
      expect(naiveToEpoch("2026-11-14T09:00:00", "+07:00")).toBe(expected);
    });
  });

  describe("the three Indonesian zones", () => {
    it("shifts by one hour per zone for the same wall-clock time", () => {
      // The reason the offset is a trait and not a constant: a Makassar event stamped
      // WIB is an hour out for every guest, and a Jayapura one two hours out.
      expect(naiveToEpoch("2026-11-14T09:00", "+07:00")).toBe(at(2026, 11, 14, 2, 0));
      expect(naiveToEpoch("2026-11-14T09:00", "+08:00")).toBe(at(2026, 11, 14, 1, 0));
      expect(naiveToEpoch("2026-11-14T09:00", "+09:00")).toBe(at(2026, 11, 14, 0, 0));
    });

    it("defaults to WIB when no offset is given", () => {
      expect(naiveToEpoch("2026-11-14T09:00")).toBe(
        naiveToEpoch("2026-11-14T09:00", DEFAULT_UTC_OFFSET),
      );
      expect(DEFAULT_UTC_OFFSET).toBe("+07:00");
    });
  });

  describe("a value that is already absolute", () => {
    it("passes a Z-suffixed instant through untouched", () => {
      // Already an instant. Stamping it again would be wrong, so the offset argument
      // must be ignored entirely — asserted with a deliberately mismatched one.
      expect(naiveToEpoch("2026-11-14T02:00:00Z", "+09:00")).toBe(
        at(2026, 11, 14, 2, 0),
      );
    });

    it("passes an offset-bearing instant through untouched", () => {
      expect(naiveToEpoch("2026-11-14T09:00:00+07:00", "+09:00")).toBe(
        at(2026, 11, 14, 2, 0),
      );
    });
  });

  describe("nothing usable", () => {
    // Every caller has a "no date yet" state. A blank date field is a normal state on
    // a real invitation, not an error, so these must be distinguishable from a real
    // instant rather than silently becoming 1970.
    it.each([
      ["an empty string", ""],
      ["whitespace", "   "],
      ["prose", "besok pagi"],
      ["a half-typed date", "2026-13-45"],
      ["null", null],
      ["undefined", undefined],
      ["a number", 20261114],
      ["an object", { when: "2026-11-14" }],
    ])("returns NaN for %s", (_label, input) => {
      expect(naiveToEpoch(input)).toBeNaN();
    });
  });
});

describe("toCalendarStamp", () => {
  it("emits the only shape Google Calendar accepts", () => {
    expect(toCalendarStamp(at(2026, 11, 14, 2, 0))).toBe("20261114T020000Z");
  });

  it("is always UTC, whichever zone the event was stamped in", () => {
    // Which is why the offset has to be resolved first: the entry then lands at the
    // right instant in whatever zone the guest's own calendar is set to.
    const wib = toCalendarStamp(naiveToEpoch("2026-11-14T09:00", "+07:00"));
    const wit = toCalendarStamp(naiveToEpoch("2026-11-14T11:00", "+09:00"));
    expect(wib).toBe("20261114T020000Z");
    expect(wit).toBe("20261114T020000Z");
  });
});

describe("UTC_OFFSET_TRAIT", () => {
  it("is changeProp, or GrapesJS writes an HTML attribute and the script never sees it", () => {
    expect(UTC_OFFSET_TRAIT.changeProp).toBe(true);
    expect(UTC_OFFSET_TRAIT.name).toBe("utcOffset");
  });

  it("offers exactly the three zones, so the value cannot be typo'd", () => {
    expect(UTC_OFFSET_TRAIT.options).toHaveLength(3);
    expect(UTC_OFFSET_TRAIT.default).toBe(DEFAULT_UTC_OFFSET);
    expect(UTC_OFFSETS.map((zone) => zone.id)).toEqual([
      "+07:00",
      "+08:00",
      "+09:00",
    ]);
  });

  it("offers only offsets naiveToEpoch can actually parse", () => {
    for (const zone of UTC_OFFSETS) {
      expect(naiveToEpoch("2026-11-14T09:00", zone.id)).not.toBeNaN();
    }
  });
});
